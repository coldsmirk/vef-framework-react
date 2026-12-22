// @vitest-environment node

import type { IncomingMessage, ServerResponse } from "node:http";

import type { HttpClient } from "./client";
import type { AuthTokens } from "./types";

import { createCipheriv, createDecipheriv } from "node:crypto";
import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";

import { BODY_ENCODING_HEADER, SKIP_AUTH_HEADER, SKIP_AUTH_VALUE } from "./constants";

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void
): Promise<TestServer> {
  const server = createServer(handler);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    server.close();
    throw new Error("The test server did not bind to a TCP port");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close(error => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    })
  };
}

function encryptAesGcmBody(payload: string, key: Buffer): string {
  const nonce = Buffer.alloc(12, 7);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(payload, "utf-8"), cipher.final()]);

  // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Buffer is the native Node HTTP/crypto representation used by this adapter test.
  return Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString("base64");
}

function decryptAesGcmBody(payload: string, key: Buffer): string {
  // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Buffer is the native Node HTTP/crypto representation used by this adapter test.
  const protectedBytes = Buffer.from(payload, "base64");
  const nonce = protectedBytes.subarray(0, 12);
  const ciphertext = protectedBytes.subarray(12, -16);
  const tag = protectedBytes.subarray(-16);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf-8");
}

let HttpClientConstructor: typeof HttpClient;

beforeAll(async () => {
  // Keep the shared ID module on its non-browser initialization path.
  vi.stubGlobal("navigator", undefined);
  const clientModule = await import("./client");
  HttpClientConstructor = clientModule.HttpClient;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("http/HttpClient Node adapter", () => {
  it("returns arbitrary binary bytes as a typed blob with the server filename", async () => {
    const payload = Buffer.from([0, 1, 127, 128, 255]);
    const server = await startServer((_request, response) => {
      response.writeHead(200, {
        "Content-Disposition": "attachment; filename=node.bin",
        "Content-Type": "application/octet-stream"
      });
      response.end(payload);
    });

    try {
      const client = new HttpClientConstructor({ baseUrl: server.baseUrl });

      const result = await client.requestFile("/file");

      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.blob.type).toBe("application/octet-stream");
      expect(result.filename).toBe("node.bin");
      expect([...new Uint8Array(await result.blob.arrayBuffer())]).toEqual([...payload]);
    } finally {
      await server.close();
    }
  });

  it("puts the transport-encoded body on the wire verbatim", async () => {
    const payload = {
      resource: "integration/adapter",
      action: "update",
      params: { script: "return input" }
    };
    // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Uint8Array#toBase64 does not exist on the Node version CI runs, and the source it verifies avoids it for the same reason.
    const expected = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64");

    let wireBody = "";
    let bodyEncodingHeader: string | undefined;
    let contentTypeHeader: string | undefined;
    const server = await startServer((request, response) => {
      bodyEncodingHeader = request.headers["x-body-encoding"] as string | undefined;
      contentTypeHeader = request.headers["content-type"];

      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
      });
      request.on("end", () => {
        wireBody = Buffer.concat(chunks).toString("utf-8");
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({
          code: 0,
          message: "ok",
          data: null
        }));
      });
    });

    try {
      const client = new HttpClientConstructor({ baseUrl: server.baseUrl });

      await client.post("/api", { data: payload, bodyEncoding: "base64" });

      // The body is already in its final wire form. Axios JSON-encodes a string
      // body whenever the content type is application/json, which would wrap the
      // base64 in double quotes — the server then cannot decode it and answers
      // 400 to every transport-encoded request.
      expect(wireBody).toBe(expected);
      expect(bodyEncodingHeader).toBe("base64");
      // The decoded body is JSON, so the declared content type must stay JSON:
      // the /api surface is guarded on it.
      expect(contentTypeHeader).toContain("application/json");
    } finally {
      await server.close();
    }
  });

  it("puts a gzipped transport-encoded body on the wire so the server can inflate it", async () => {
    const payload = {
      resource: "integration/ops",
      action: "dry_run",
      params: { script: "return input" }
    };

    let wireBody = "";
    let bodyEncodingHeader: string | undefined;
    const server = await startServer((request, response) => {
      bodyEncodingHeader = request.headers["x-body-encoding"] as string | undefined;

      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
      });
      request.on("end", () => {
        wireBody = Buffer.concat(chunks).toString("utf-8");
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({
          code: 0,
          message: "ok",
          data: null
        }));
      });
    });

    try {
      const client = new HttpClientConstructor({ baseUrl: server.baseUrl });

      await client.post("/api", { data: payload, bodyEncoding: "gzip+base64" });

      // Asserted on the wire text, not just on what it decodes to: Node's base64
      // decoder silently skips characters outside the alphabet, so a
      // JSON-string wrapper would still round-trip and the round-trip alone
      // would prove nothing. The server's Go decoder rejects it outright.
      expect(wireBody).toMatch(/^[A-Z0-9+/]+={0,2}$/i);

      // Decode the way the server does: base64 first, then inflate.
      // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Uint8Array.fromBase64 does not exist on the Node version CI runs.
      const compressed = Buffer.from(wireBody, "base64");
      const inflated = bodyEncodingHeader === "gzip+base64"
        ? gunzipSync(compressed).toString("utf-8")
        : compressed.toString("utf-8");

      expect(JSON.parse(inflated)).toEqual(payload);
    } finally {
      await server.close();
    }
  });

  it("interoperates with Node AES-GCM for protected request and response bodies", async () => {
    const key = Buffer.alloc(32, 3);
    // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Buffer is the native Node key representation used by this adapter test.
    const keyBase64 = key.toString("base64");
    const payload = {
      resource: "system/user",
      action: "create",
      params: { name: "alice ✓" }
    };
    let decryptedRequest = "";
    let requestEncoding: string | undefined;
    const server = await startServer((request, response) => {
      requestEncoding = request.headers["x-body-encoding"] as string | undefined;
      const chunks: Buffer[] = [];

      request.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
      });
      request.on("end", () => {
        decryptedRequest = decryptAesGcmBody(Buffer.concat(chunks).toString("utf-8"), key);
        const result = JSON.stringify({
          code: 0,
          message: "ok",
          data: { id: 7 }
        });

        response.writeHead(200, {
          "Content-Type": "application/json",
          [BODY_ENCODING_HEADER]: "aes-gcm+base64"
        });
        response.end(encryptAesGcmBody(result, key));
      });
    });

    try {
      const client = new HttpClientConstructor({
        baseUrl: server.baseUrl,
        protectedBodyEncoding: {
          encoding: "aes-gcm+base64",
          key: keyBase64
        }
      });

      const result = await client.post<{ id: number }>("/api", { data: payload });

      expect(requestEncoding).toBe("aes-gcm+base64");
      expect(decryptedRequest).toBe(JSON.stringify(payload));
      expect(result.data).toEqual({ id: 7 });
    } finally {
      await server.close();
    }
  });

  it("parses a Buffer 401 envelope and returns the retried binary response", async () => {
    const expiredCode = 41_001;
    const oldTokens: Readonly<AuthTokens> = { accessToken: "OLD", refreshToken: "RT" };
    const renewedTokens: Readonly<AuthTokens> = { accessToken: "NEW", refreshToken: "RT2" };
    const authorizationHeaders: Array<string | undefined> = [];
    let requestCount = 0;
    let currentTokens = oldTokens;
    const server = await startServer((request, response) => {
      requestCount += 1;
      authorizationHeaders.push(request.headers.authorization);

      if (requestCount === 1) {
        response.writeHead(401, { "Content-Type": "application/json" });
        response.end(JSON.stringify({
          code: expiredCode,
          message: "token expired",
          data: null
        }));
        return;
      }

      response.writeHead(200, {
        "Content-Disposition": "attachment; filename=refreshed.bin",
        "Content-Type": "application/octet-stream"
      });
      response.end(Buffer.from([255, 0, 128]));
    });
    const refreshToken = vi.fn(() => renewedTokens);
    const setAuthTokens = vi.fn((tokens: Readonly<AuthTokens>) => {
      currentTokens = tokens;
    });

    try {
      const client = new HttpClientConstructor({
        baseUrl: server.baseUrl,
        getAuthTokens: () => currentTokens,
        setAuthTokens,
        refreshToken,
        tokenExpiredCode: expiredCode
      });

      const result = await client.requestFile("/file");

      expect(refreshToken).toHaveBeenCalledTimes(1);
      expect(setAuthTokens).toHaveBeenCalledWith(renewedTokens);
      expect(authorizationHeaders).toEqual(["Bearer OLD", "Bearer NEW"]);
      expect(result.filename).toBe("refreshed.bin");
      expect([...new Uint8Array(await result.blob.arrayBuffer())]).toEqual([255, 0, 128]);
    } finally {
      await server.close();
    }
  });

  it("cancels a request queued behind refresh without canceling the shared refresh", async () => {
    const expiredCode = 41_001;
    const oldTokens: Readonly<AuthTokens> = { accessToken: "OLD", refreshToken: "RT" };
    const renewedTokens: Readonly<AuthTokens> = { accessToken: "NEW", refreshToken: "RT2" };
    const refresh = Promise.withResolvers<Readonly<AuthTokens>>();
    const refreshStarted = Promise.withResolvers<void>();
    let currentTokens = oldTokens;
    let queuedRequestCount = 0;
    const server = await startServer((request, response) => {
      if (request.url === "/queued") {
        queuedRequestCount += 1;
      }

      if (request.headers.authorization === "Bearer OLD") {
        response.writeHead(401, { "Content-Type": "application/json" });
        response.end(JSON.stringify({
          code: expiredCode,
          message: "token expired",
          data: null
        }));
        return;
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        code: 0,
        message: "ok",
        data: request.url
      }));
    });

    try {
      const client = new HttpClientConstructor({
        baseUrl: server.baseUrl,
        getAuthTokens: () => currentTokens,
        setAuthTokens: tokens => {
          currentTokens = tokens;
        },
        refreshToken: () => {
          refreshStarted.resolve();
          return refresh.promise;
        },
        tokenExpiredCode: expiredCode
      });
      const triggeringRequest = client.get<string>("/trigger");

      await refreshStarted.promise;

      const controller = new AbortController();
      const queuedRequest = client.get("/queued", { signal: controller.signal });
      controller.abort();

      await expect(queuedRequest).rejects.toMatchObject({
        code: "ERR_CANCELED",
        name: "CanceledError"
      });
      expect(queuedRequestCount).toBe(0);

      refresh.resolve(renewedTokens);

      await expect(triggeringRequest).resolves.toMatchObject({ data: "/trigger" });
      expect(currentTokens).toBe(renewedTokens);
    } finally {
      refresh.resolve(renewedTokens);
      await server.close();
    }
  });

  it("cancels the 401 caller while allowing its shared refresh to finish", async () => {
    const expiredCode = 41_001;
    const oldTokens: Readonly<AuthTokens> = { accessToken: "OLD", refreshToken: "RT" };
    const renewedTokens: Readonly<AuthTokens> = { accessToken: "NEW", refreshToken: "RT2" };
    const refresh = Promise.withResolvers<Readonly<AuthTokens>>();
    const refreshStarted = Promise.withResolvers<void>();
    let currentTokens = oldTokens;
    let requestCount = 0;
    const server = await startServer((_request, response) => {
      requestCount += 1;
      response.writeHead(401, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        code: expiredCode,
        message: "token expired",
        data: null
      }));
    });

    try {
      const client = new HttpClientConstructor({
        baseUrl: server.baseUrl,
        getAuthTokens: () => currentTokens,
        setAuthTokens: tokens => {
          currentTokens = tokens;
        },
        refreshToken: () => {
          refreshStarted.resolve();
          return refresh.promise;
        },
        tokenExpiredCode: expiredCode
      });
      const controller = new AbortController();
      const request = client.get("/trigger", { signal: controller.signal });

      await refreshStarted.promise;

      const refreshCompletion = client.ensureTokenRefreshed(false);
      controller.abort();

      await expect(request).rejects.toMatchObject({
        code: "ERR_CANCELED",
        name: "CanceledError"
      });

      refresh.resolve(renewedTokens);

      await expect(refreshCompletion).resolves.toBe(true);
      expect(currentTokens).toBe(renewedTokens);
      expect(requestCount).toBe(1);
    } finally {
      refresh.resolve(renewedTokens);
      await server.close();
    }
  });

  it("notifies once when a canceled 401 caller's shared refresh fails", async () => {
    const expiredCode = 41_001;
    const oldTokens: Readonly<AuthTokens> = { accessToken: "OLD", refreshToken: "RT" };
    const refresh = Promise.withResolvers<Readonly<AuthTokens>>();
    const refreshStarted = Promise.withResolvers<void>();
    const notification = Promise.withResolvers<void>();
    const onUnauthenticated = vi.fn(() => notification.resolve());
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let requestCount = 0;
    const server = await startServer((_request, response) => {
      requestCount += 1;
      response.writeHead(401, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        code: expiredCode,
        message: "token expired",
        data: null
      }));
    });

    try {
      const client = new HttpClientConstructor({
        baseUrl: server.baseUrl,
        getAuthTokens: () => oldTokens,
        setAuthTokens: () => undefined,
        refreshToken: () => {
          refreshStarted.resolve();
          return refresh.promise;
        },
        tokenExpiredCode: expiredCode,
        onUnauthenticated
      });
      const controller = new AbortController();
      const request = client.get("/trigger", { signal: controller.signal });

      await refreshStarted.promise;

      const refreshObserver = client.ensureTokenRefreshed(false);
      controller.abort();

      await expect(request).rejects.toMatchObject({
        code: "ERR_CANCELED",
        name: "CanceledError"
      });

      refresh.reject(new Error("refresh failed"));

      await notification.promise;
      await expect(refreshObserver).resolves.toBe(false);
      expect(onUnauthenticated).toHaveBeenCalledTimes(1);
      expect(requestCount).toBe(1);
    } finally {
      refresh.reject(new Error("refresh failed"));
      consoleError.mockRestore();
      await server.close();
    }
  });
});

describe("http/HttpClient token refresh with overlapping requests", () => {
  const expiredCode = 1002;
  const oldTokens: Readonly<AuthTokens> = { accessToken: "OLD", refreshToken: "RT" };
  const renewedTokens: Readonly<AuthTokens> = { accessToken: "NEW", refreshToken: "RT2" };

  interface ExpiringSession {
    client: HttpClient;
    onUnauthenticated: ReturnType<typeof vi.fn>;
    refreshToken: ReturnType<typeof vi.fn>;
    close: () => Promise<void>;
  }

  /**
   * A server that accepts only the renewed token and may hold back its answer
   * to a request carrying the old one, so a test decides when each 401 lands.
   */
  async function startExpiringSession(
    holdExpired: Record<string, Promise<void>>,
    refresh: (client: HttpClient) => Promise<Readonly<AuthTokens>>
  ): Promise<ExpiringSession> {
    const server = await startServer((request, response) => {
      const answer = (status: number, body: object) => {
        response.writeHead(status, { "Content-Type": "application/json" });
        response.end(JSON.stringify(body));
      };

      if (request.headers.authorization === "Bearer NEW") {
        answer(200, {
          code: 0,
          message: "ok",
          data: request.url
        });
        return;
      }

      void Promise.resolve(holdExpired[request.url ?? ""]).then(() => answer(401, {
        code: expiredCode,
        message: "token expired",
        data: null
      }));
    });
    let currentTokens = oldTokens;
    const onUnauthenticated = vi.fn();
    const refreshToken = vi.fn<() => Promise<Readonly<AuthTokens>>>();
    const client = new HttpClientConstructor({
      baseUrl: server.baseUrl,
      getAuthTokens: () => currentTokens,
      setAuthTokens: tokens => {
        currentTokens = tokens;
      },
      refreshToken,
      tokenExpiredCode: expiredCode,
      onUnauthenticated,
      showInfoMessage: vi.fn()
    });
    refreshToken.mockImplementation(() => refresh(client));

    return {
      client,
      onUnauthenticated,
      refreshToken,
      close: server.close
    };
  }

  it("retries a request whose 401 arrives while another request is refreshing", async () => {
    const refreshStarted = Promise.withResolvers<void>();
    const finishRefresh = Promise.withResolvers<void>();
    const session = await startExpiringSession({ "/second": refreshStarted.promise }, async () => {
      refreshStarted.resolve();
      await finishRefresh.promise;
      return renewedTokens;
    });

    try {
      const requests = Promise.allSettled([session.client.get("/first"), session.client.get("/second")]);

      await refreshStarted.promise;
      // Leave the second 401 time to reach the client before the refresh ends.
      await new Promise(resolve => {
        setTimeout(resolve, 50);
      });
      finishRefresh.resolve();

      expect(await requests).toMatchObject([
        { status: "fulfilled", value: { data: "/first" } },
        { status: "fulfilled", value: { data: "/second" } }
      ]);
      expect(session.refreshToken).toHaveBeenCalledTimes(1);
      expect(session.onUnauthenticated).not.toHaveBeenCalled();
    } finally {
      await session.close();
    }
  });

  it("retries a request whose 401 arrives after the token was renewed without refreshing again", async () => {
    const renewed = Promise.withResolvers<void>();
    const session = await startExpiringSession({ "/late": renewed.promise }, () => Promise.resolve(renewedTokens));

    try {
      const late = session.client.get("/late");

      await expect(session.client.get("/first")).resolves.toMatchObject({ data: "/first" });
      renewed.resolve();

      await expect(late).resolves.toMatchObject({ data: "/late" });
      expect(session.refreshToken).toHaveBeenCalledTimes(1);
      expect(session.onUnauthenticated).not.toHaveBeenCalled();
    } finally {
      renewed.resolve();
      await session.close();
    }
  });

  it("ends the session once when the refresh request itself is answered with an expired 401", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refreshStarted = Promise.withResolvers<void>();
    const session = await startExpiringSession({ "/second": refreshStarted.promise }, async client => {
      refreshStarted.resolve();
      const result = await client.post<AuthTokens>("/refresh", { headers: { [SKIP_AUTH_HEADER]: SKIP_AUTH_VALUE } });
      return result.data;
    });

    try {
      const requests = await Promise.allSettled([session.client.get("/first"), session.client.get("/second")]);

      expect(requests.map(request => request.status)).toEqual(["rejected", "rejected"]);
      expect(session.refreshToken).toHaveBeenCalledTimes(1);
      expect(session.onUnauthenticated).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
      await session.close();
    }
  });
});
