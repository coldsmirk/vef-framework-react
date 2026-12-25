import type { ProTableRef } from "@vef-framework-react/components";
import type { LinkageContextSource } from "@vef-framework-react/form-editor";
import type { ReactElement } from "react";

import type { FormApiEntry, FormApiSearch } from "../../types";
import type { FormApiCatalogPageProps } from "./props";

import {
  ActionButton,
  Button,
  FlexCard,
  Icon,
  Input,
  OperationButton,
  Page,
  PermissionGate,
  ProTable,
  Select,
  showSuccessMessage,
  Title
} from "@vef-framework-react/components";
import { useMutation, useQueryClient } from "@vef-framework-react/core";
import { EditIcon, PlusIcon, SearchIcon, TrashIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { useFormApi } from "../../api";
import { FORM_API_PERMISSIONS } from "../../permissions";
import { buildFormApiColumns } from "./columns";
import { EntryDrawer } from "./entry-drawer";
import {
  filterBarCss,
  filterGroupInputCss,
  filterInputCss,
  filterStatusSelectCss,
  toolbarRowCss
} from "./styles";

export type { FormApiCatalogPageProps } from "./props";

const NO_CONTEXT_SOURCES: readonly LinkageContextSource[] = [];

const ENABLED_OPTIONS = [
  { label: "已启用", value: "true" },
  { label: "已停用", value: "false" }
];

interface DrawerState {
  open: boolean;
  entry: FormApiEntry | null;
}

const CLOSED_DRAWER: DrawerState = { open: false, entry: null };

function FormApiCatalogContent({
  canManage,
  columnStorageKey,
  contextSources,
  managePermission,
  title
}: {
  canManage: boolean;
  columnStorageKey: string;
  contextSources: readonly LinkageContextSource[];
  managePermission: string;
  title?: FormApiCatalogPageProps["title"];
}): ReactElement {
  const api = useFormApi();
  const queryClient = useQueryClient();
  const tableRef = useRef<ProTableRef>(null);

  const [keyword, setKeyword] = useState("");
  const [groupName, setGroupName] = useState("");
  const [isEnabled, setIsEnabled] = useState<boolean | undefined>(undefined);
  const [drawer, setDrawer] = useState<DrawerState>(CLOSED_DRAWER);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const queryParams = useMemo<FormApiSearch>(() => {
    const trimmedKeyword = keyword.trim();
    const trimmedGroup = groupName.trim();

    return {
      ...trimmedKeyword.length > 0 && { keyword: trimmedKeyword },
      ...trimmedGroup.length > 0 && { groupName: trimmedGroup },
      ...isEnabled !== undefined && { isEnabled }
    };
  }, [keyword, groupName, isEnabled]);

  const hasFilters = keyword.trim().length > 0 || groupName.trim().length > 0 || isEnabled !== undefined;

  async function invalidateCatalogQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [api.findPage.key] }),
      queryClient.invalidateQueries({ queryKey: [api.findCatalog.key] }),
      queryClient.invalidateQueries({ queryKey: [api.findCandidates.key] })
    ]);
    tableRef.current?.refetch();
  }

  const toggleMutation = useMutation({
    mutationFn: api.toggleEnabled
  });

  const deleteMutation = useMutation({
    mutationFn: api.remove
  });

  async function handleToggleEnabled(entry: FormApiEntry, nextEnabled: boolean) {
    setTogglingId(entry.id);

    try {
      await toggleMutation.mutateAsync({ id: entry.id, isEnabled: nextEnabled });
      showSuccessMessage(nextEnabled ? "已启用该接口" : "已停用该接口");
      await invalidateCatalogQueries();
    } catch {
      /* Global error feedback displays the failure */
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(entry: FormApiEntry) {
    try {
      await deleteMutation.mutateAsync({ id: entry.id });
      showSuccessMessage("已删除接口条目");
      await invalidateCatalogQueries();
    } catch {
      /* Global error feedback displays the failure */
    }
  }

  const columns = buildFormApiColumns({
    canManage,
    togglingId,
    onToggleEnabled: handleToggleEnabled
  });

  return (
    <>
      <FlexCard
        styles={{ body: { minHeight: "14rem" } }}
        title={(
          <div css={toolbarRowCss}>
            <Title level={5} style={{ margin: 0 }}>{title ?? "表单接口目录"}</Title>

            {canManage && (
              <ActionButton
                icon={<Icon component={PlusIcon} />}
                type="primary"
                onClick={() => setDrawer({ open: true, entry: null })}
              >
                新增接口
              </ActionButton>
            )}
          </div>
        )}
      >
        <ProTable<FormApiEntry, FormApiSearch>
          ref={tableRef}
          columns={columns}
          columnSettings={{ storageKey: columnStorageKey }}
          queryFn={api.findPage}
          queryParams={queryParams}
          rowKey="id"
          header={(
            <div css={filterBarCss}>
              <Input
                allowClear
                aria-label="关键字筛选"
                css={filterInputCss}
                placeholder="搜索名称或接口"
                prefix={<Icon component={SearchIcon} />}
                value={keyword}
                onChange={event => setKeyword(event.target.value)}
              />

              <Input
                allowClear
                aria-label="分组筛选"
                css={filterGroupInputCss}
                placeholder="分组名称"
                value={groupName}
                onChange={event => setGroupName(event.target.value)}
              />

              <Select<"true" | "false">
                allowClear
                aria-label="启用状态筛选"
                css={filterStatusSelectCss}
                options={ENABLED_OPTIONS}
                placeholder="启用状态"
                value={isEnabled === undefined ? undefined : String(isEnabled) as "true" | "false"}
                onChange={next => setIsEnabled(next === undefined ? undefined : next === "true")}
              />

              {hasFilters && (
                <Button
                  type="link"
                  onClick={() => {
                    setKeyword("");
                    setGroupName("");
                    setIsEnabled(undefined);
                  }}
                >
                  重置
                </Button>
              )}
            </div>
          )}
          operationColumn={{
            width: 148,
            requiredPermissions: [managePermission],
            render(row) {
              return (
                <>
                  <OperationButton
                    color="primary"
                    icon={<Icon component={EditIcon} />}
                    requiredPermissions={managePermission}
                    onClick={() => setDrawer({ open: true, entry: row })}
                  >
                    编辑
                  </OperationButton>

                  <OperationButton
                    confirmable
                    color="danger"
                    confirmDescription={`确定从目录中删除“${row.label}”？`}
                    icon={<Icon component={TrashIcon} />}
                    requiredPermissions={managePermission}
                    onClick={() => handleDelete(row)}
                  >
                    删除
                  </OperationButton>
                </>
              );
            }
          }}
        />
      </FlexCard>

      <EntryDrawer
        contextSources={contextSources}
        entry={drawer.entry}
        open={drawer.open}
        onClose={() => setDrawer(CLOSED_DRAWER)}
        onSaved={async () => {
          showSuccessMessage(drawer.entry ? "接口条目已更新" : "接口条目已新增");
          setDrawer(CLOSED_DRAWER);
          await invalidateCatalogQueries();
        }}
      />
    </>
  );
}

/**
 * Full-page management console for `sys/form_api`: filterable list with live
 * drift statuses, inline enable toggle, candidate picker, channel-aware
 * parameter & default-value configuration, and option-mapping editor.
 */
export function FormApiCatalogPage({
  columnStorageKey = "sys.form_api",
  contextSources = NO_CONTEXT_SOURCES,
  permissions,
  title
}: FormApiCatalogPageProps): ReactElement {
  const managePermission = permissions?.manage ?? FORM_API_PERMISSIONS.manage;

  return (
    <Page margin>
      <PermissionGate requiredPermissions={managePermission}>
        {canManage => (
          <FormApiCatalogContent
            canManage={canManage}
            columnStorageKey={columnStorageKey}
            contextSources={contextSources}
            managePermission={managePermission}
            title={title}
          />
        )}
      </PermissionGate>
    </Page>
  );
}
