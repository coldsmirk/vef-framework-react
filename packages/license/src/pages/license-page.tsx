import type { DescriptionsItem, TableColumn } from "@vef-framework-react/components";
import type { ChangeEvent } from "react";

import type { EntitlementStatus, LicenseStatus } from "../types";

import {
  Alert,
  Button,
  Descriptions,
  Flex,
  Icon,
  Input,
  Page,
  PermissionGate,
  showSuccessMessage,
  Stack,
  Table,
  Tag,
  Text,
  Title
} from "@vef-framework-react/components";
import { useMutation, useQuery, useQueryClient } from "@vef-framework-react/core";
import { FileKeyIcon, FolderOpenIcon } from "lucide-react";
import { useRef, useState } from "react";

import { useLicenseApi } from "../api";
import { formatLicenseTime, isLicenseUsable, LICENSE_STATE_LABELS } from "../components/license-state";
import { LicenseStateTag } from "../components/license-state-tag";
import { LICENSE_PERMISSIONS } from "../permissions";

function statusItems(status: LicenseStatus): DescriptionsItem[] {
  const { license } = status;
  const items: DescriptionsItem[] = [
    {
      key: "product",
      label: "产品",
      children: status.productName
    },
    {
      key: "state",
      label: "授权状态",
      children: <LicenseStateTag state={status.state} />
    },
    {
      key: "deploymentCode",
      label: "部署码",
      children: <Text code copyable>{status.deploymentCode}</Text>
    }
  ];

  if (!license) {
    return items;
  }

  items.push(
    {
      key: "licensee",
      label: "授权单位",
      children: license.licensee
    },
    {
      key: "id",
      label: "授权编号",
      children: license.id
    },
    {
      key: "issuedAt",
      label: "签发时间",
      children: formatLicenseTime(license.issuedAt)
    },
    {
      key: "expiresAt",
      label: "到期时间",
      children: license.expiresAt ? formatLicenseTime(license.expiresAt) : "永久"
    }
  );

  if (status.graceEndsAt) {
    items.push({
      key: "graceEndsAt",
      label: "宽限期至",
      children: formatLicenseTime(status.graceEndsAt)
    });
  }

  if (license.maintenanceExpiresAt) {
    items.push({
      key: "maintenanceExpiresAt",
      label: "维保截止",
      children: formatLicenseTime(license.maintenanceExpiresAt)
    });
  }

  items.push({
    key: "importedAt",
    label: "导入时间",
    children: formatLicenseTime(status.importedAt)
  });

  return items;
}

const ENTITLEMENT_COLUMNS: Array<TableColumn<EntitlementStatus>> = [
  {
    title: "授权项",
    dataIndex: "name",
    render: (_: string, entitlement: EntitlementStatus) => entitlement.known
      ? entitlement.name
      : (
          <Flex align="center" gap="small">
            <Text>{entitlement.code}</Text>
            <Tag>当前版本未包含</Tag>
          </Flex>
        )
  },
  {
    title: "编码",
    dataIndex: "code",
    render: (code: string) => <Text code>{code}</Text>
  },
  {
    title: "到期时间",
    dataIndex: "expiresAt",
    render: (expiresAt?: string) => expiresAt ? formatLicenseTime(expiresAt) : "永久"
  },
  {
    title: "状态",
    dataIndex: "state",
    render: (_: string, entitlement: EntitlementStatus) => <LicenseStateTag state={entitlement.state} />
  }
];

function LicenseImport() {
  const api = useLicenseApi();
  const client = useQueryClient();
  const [content, setContent] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const mutation = useMutation({
    mutationFn: api.importLicense,
    onSuccess: async () => {
      setContent("");
      showSuccessMessage("授权已导入");
      await Promise.all(
        [api.getLicenseStatus.key, api.getLicenseSummary.key, api.findGrantedItems.key].map(key => client.invalidateQueries({ queryKey: [key] }))
      );
    }
  });

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file) {
      setContent(await file.text());
    }
  }

  return (
    <Stack gap={12}>
      <Title level={5} style={{ margin: 0 }}>导入授权</Title>
      <Text type="secondary">选择厂商提供的授权文件，或将其内容粘贴到下方。导入后立即生效；新增或减少的功能模块需重启服务后完全生效。</Text>

      <Input.TextArea
        aria-label="授权文件内容"
        autoSize={{ minRows: 4, maxRows: 10 }}
        placeholder="-----BEGIN VEF LICENSE-----"
        value={content}
        onChange={event => setContent(event.target.value)}
      />

      <input
        ref={fileInput}
        hidden
        accept=".lic,.txt"
        aria-label="授权文件"
        type="file"
        onChange={readFile}
      />

      <Flex gap="small">
        <Button icon={<Icon component={FolderOpenIcon} />} onClick={() => fileInput.current?.click()}>选择文件</Button>

        <Button
          disabled={content.trim() === ""}
          icon={<Icon component={FileKeyIcon} />}
          loading={mutation.isPending}
          type="primary"
          onClick={() => mutation.mutate({ content })}
        >
          导入授权
        </Button>
      </Flex>
    </Stack>
  );
}

function LicenseDetails({ status }: { status: LicenseStatus }) {
  const limits = Object.entries(status.license?.limits ?? {});

  return (
    <Stack gap={16}>
      {status.restartRequired && <Alert showIcon title="授权的功能范围已变化，重启服务后完全生效。" type="warning" />}

      {!isLicenseUsable(status.state) && (
        <Alert
          showIcon
          description={status.reason}
          title={`${LICENSE_STATE_LABELS[status.state]}：已授权的功能暂不可用。申请授权时请向厂商提供部署码。`}
          type="error"
        />
      )}

      <Descriptions bordered column={2} items={statusItems(status)} size="small" styles={{ label: { width: 100 } }} />

      {status.entitlements.length > 0 && (
        <Table<EntitlementStatus>
          columns={ENTITLEMENT_COLUMNS}
          dataSource={status.entitlements}
          pagination={false}
          rowKey="code"
          size="small"
        />
      )}

      {limits.length > 0 && (
        <Descriptions
          bordered
          column={2}
          size="small"
          title="授权数量"
          items={limits.map(([name, value]) => {
            return {
              key: name,
              label: name,
              children: value
            };
          })}
        />
      )}
    </Stack>
  );
}

/**
 * The license page: what the deployment is licensed for, the deployment code a
 * license is applied for with, and — for those allowed — the import.
 */
export function LicensePage() {
  const { getLicenseStatus } = useLicenseApi();
  const { data: status, error } = useQuery({ queryFn: getLicenseStatus, queryKey: [getLicenseStatus.key] });

  return (
    <Page margin scrollable>
      <Stack gap={16}>
        <Title level={4} style={{ margin: 0 }}>系统授权</Title>
        {error && <Alert showIcon title={error.message} type="error" />}
        {status && <LicenseDetails status={status} />}

        <PermissionGate requiredPermissions={LICENSE_PERMISSIONS.import}>
          <LicenseImport />
        </PermissionGate>
      </Stack>
    </Page>
  );
}
