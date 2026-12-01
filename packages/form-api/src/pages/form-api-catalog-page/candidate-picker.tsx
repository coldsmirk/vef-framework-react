import type { ReactElement } from "react";

import type { FormApiCandidate } from "../../types";

import { Alert, Empty, Icon, Input, Pagination, Spin, Tag, Text } from "@vef-framework-react/components";
import { useQuery } from "@vef-framework-react/core";
import { SearchIcon } from "lucide-react";
import { useState } from "react";

import { useFormApi } from "../../api";
import { formatEndpoint } from "./model";
import {
  candidateListCss,
  candidateMetaCss,
  candidatePaginationCss,
  candidateRowCss,
  candidateRowSelectedCss,
  cellStackCss,
  centeredEmptyCss,
  codeTextCss,
  endpointCellCss,
  mutedCodeTextCss
} from "./styles";

const CANDIDATE_PAGE_SIZE = 8;

export interface CandidatePickerProps {
  selectedEndpoint?: { resource: string; action: string; version: string };
  onSelect: (candidate: FormApiCandidate) => void;
}

export function CandidatePicker({
  onSelect,
  selectedEndpoint
}: CandidatePickerProps): ReactElement {
  const api = useFormApi();
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);

  const trimmedKeyword = keyword.trim();
  const search = {
    ...trimmedKeyword.length > 0 && { keyword: trimmedKeyword },
    page,
    size: CANDIDATE_PAGE_SIZE
  };

  const {
    data,
    error,
    isFetching,
    isLoading
  } = useQuery({
    meta: { shouldShowErrorFeedback: false },
    queryFn: api.findCandidates,
    queryKey: [api.findCandidates.key, search]
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div css={candidateListCss}>
      <Input
        allowClear
        aria-label="搜索候选接口"
        placeholder="按资源或动作关键字搜索只读 RPC 接口"
        prefix={<Icon component={SearchIcon} />}
        value={keyword}
        onChange={event => {
          setKeyword(event.target.value);
          setPage(1);
        }}
      />

      {error && <Alert showIcon title={error.message || "加载候选接口失败"} type="error" />}

      {isLoading
        ? (
            <div css={centeredEmptyCss}>
              <Spin />
            </div>
          )
        : items.length === 0
          ? (
              <div css={centeredEmptyCss}>
                <Empty
                  description={trimmedKeyword.length > 0 ? "未找到匹配的候选接口" : "暂无可新增的只读 RPC 候选接口"}
                />
              </div>
            )
          : (
              <Spin spinning={isFetching}>
                <div css={candidateListCss} role="list">
                  {items.map(candidate => {
                    const endpoint = formatEndpoint(candidate.resource, candidate.action);
                    const isSelected = selectedEndpoint !== undefined
                      && selectedEndpoint.resource === candidate.resource
                      && selectedEndpoint.action === candidate.action
                      && selectedEndpoint.version === candidate.version;

                    return (
                      <button
                        key={`${candidate.resource}:${candidate.action}:${candidate.version}`}
                        aria-pressed={isSelected}
                        css={[candidateRowCss, isSelected && candidateRowSelectedCss]}
                        type="button"
                        onClick={() => onSelect(candidate)}
                      >
                        <div css={cellStackCss}>
                          <div css={endpointCellCss}>
                            <span css={codeTextCss}>{endpoint}</span>
                            <Tag>{candidate.version || "v1"}</Tag>
                          </div>

                          {candidate.permission
                            ? <span css={mutedCodeTextCss}>{`权限：${candidate.permission}`}</span>
                            : <Text type="secondary">无需额外权限</Text>}
                        </div>

                        <div css={candidateMetaCss}>
                          <Tag color={candidate.resultDeclared ? "success" : "default"}>
                            {candidate.resultDeclared ? "已声明返回结构" : "未声明返回结构"}
                          </Tag>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Spin>
            )}

      {total > CANDIDATE_PAGE_SIZE && (
        <div css={candidatePaginationCss}>
          <Pagination
            current={page}
            pageSize={CANDIDATE_PAGE_SIZE}
            showSizeChanger={false}
            size="small"
            total={total}
            onChange={nextPage => setPage(nextPage)}
          />
        </div>
      )}
    </div>
  );
}
