# 数字生命自动回复管理台 SDD

## 1. 目标

本文定义自动回复管理台前端所需的后端接口与数据结构，供另一个代码仓实现服务端能力。前端页面当前包含：

- 顶部运行态：自动回复服务、WeLinkCLI 认证、CodeAgent 服务。
- 顶部主控：暂停/启动自动回复。
- 左侧实时日志：默认最近 200 条，支持关键字查询、向上加载更早日志、日志级别高亮。
- 右侧配置台：工号、默认 skill、回复后缀、回复时机、日志持久化、生效群聊/私聊与 skill 路由。

后端需要提供稳定 JSON API，并可选提供 SSE 或 WebSocket 事件流用于实时日志和运行态刷新。

## 2. 约定

基础路径建议为 `/api`。

时间字段统一使用 ISO 8601，例如 `2026-07-05T17:12:23.381Z`。

所有写接口建议返回最新资源状态，避免前端二次拉取。

配置写入使用 `revision` 做乐观锁。前端保存时带上当前 `revision`，后端若发现配置已被其他进程修改，返回 `409 CONFIG_REVISION_CONFLICT`。

后端不要在任何 GET 响应中返回 LLM API Key 明文，只返回 `apiKeyRef`、`apiKeyMasked` 或 `hasApiKey`。

## 3. 首屏聚合接口

### `GET /api/console/bootstrap`

用途：前端页面首次加载时一次性获取配置、运行态、skill 候选项和最近日志。

响应：

```json
{
  "serverTime": "2026-07-05T17:12:23.381Z",
  "config": {
    "revision": "cfg_00042",
    "userAccount": "E06231",
    "replyTiming": {
      "mode": "away",
      "awayMinutes": 5
    },
    "defaultSkill": "通用回复 skill",
    "replySuffix": "",
    "persistLogs": true,
    "llm": {
      "provider": "openai-compatible",
      "model": "gpt-4.1-mini",
      "baseUrl": "https://llm.example.internal/v1",
      "temperature": 0.2,
      "maxTokens": 2048,
      "timeoutMs": 60000,
      "apiKeyRef": "secret:digital-life-llm",
      "apiKeyMasked": "sk-***"
    },
    "effectiveScopes": [
      {
        "scopeId": "group:9283771",
        "type": "group",
        "displayName": "产品推进群",
        "enabled": true,
        "skill": "项目推进 skill"
      },
      {
        "scopeId": "private:E10428",
        "type": "private",
        "displayName": "王明",
        "enabled": true,
        "skill": "客户跟进 skill"
      }
    ]
  },
  "runtime": {
    "autoReplyPaused": false,
    "services": [
      {
        "id": "autoReply",
        "label": "自动回复服务",
        "state": "ok",
        "shortText": "运行",
        "detail": "轮询正常，最近一次同步在刚刚",
        "updatedAt": "2026-07-05T17:12:20.100Z"
      },
      {
        "id": "welinkCli",
        "label": "WeLinkCLI",
        "state": "warning",
        "shortText": "认证",
        "detail": "认证有效，建议过期前更新授权",
        "updatedAt": "2026-07-05T17:09:01.001Z"
      },
      {
        "id": "codeAgent",
        "label": "CodeAgent",
        "state": "ok",
        "shortText": "正常",
        "detail": "最近一次 skill 调用成功",
        "updatedAt": "2026-07-05T17:12:18.900Z"
      }
    ]
  },
  "skills": [
    {
      "id": "通用回复 skill",
      "label": "通用回复 skill",
      "source": "local"
    }
  ],
  "logs": {
    "items": [
      {
        "id": "log_000503",
        "sequence": 503,
        "timestamp": "2026-07-05T17:41:34.000Z",
        "level": "SUCCESS",
        "message": "#503 sent reply to group:9283771",
        "source": "sender",
        "scopeId": "group:9283771",
        "traceId": "trace_abc123"
      }
    ],
    "limit": 200,
    "hasMoreBefore": true,
    "beforeCursor": "seq:503",
    "latestSequence": 520
  }
}
```

## 4. 配置接口

### `GET /api/config`

用途：单独读取当前配置。返回结构同 `bootstrap.config`。

### `PUT /api/config`

用途：保存配置台的所有配置项。

请求：

```json
{
  "revision": "cfg_00042",
  "userAccount": "E06231",
  "replyTiming": {
    "mode": "away",
    "awayMinutes": 5
  },
  "defaultSkill": "通用回复 skill",
  "replySuffix": " -- 数字生命",
  "persistLogs": true,
  "llm": {
    "provider": "openai-compatible",
    "model": "gpt-4.1-mini",
    "baseUrl": "https://llm.example.internal/v1",
    "temperature": 0.2,
    "maxTokens": 2048,
    "timeoutMs": 60000,
    "apiKeyRef": "secret:digital-life-llm"
  },
  "effectiveScopes": [
    {
      "scopeId": "group:9283771",
      "type": "group",
      "displayName": "产品推进群",
      "enabled": true,
      "skill": "项目推进 skill"
    }
  ]
}
```

成功响应：

```json
{
  "config": {
    "revision": "cfg_00043",
    "userAccount": "E06231",
    "replyTiming": {
      "mode": "away",
      "awayMinutes": 5
    },
    "defaultSkill": "通用回复 skill",
    "replySuffix": " -- 数字生命",
    "persistLogs": true,
    "llm": {
      "provider": "openai-compatible",
      "model": "gpt-4.1-mini",
      "baseUrl": "https://llm.example.internal/v1",
      "temperature": 0.2,
      "maxTokens": 2048,
      "timeoutMs": 60000,
      "apiKeyRef": "secret:digital-life-llm",
      "apiKeyMasked": "sk-***"
    },
    "effectiveScopes": [
      {
        "scopeId": "group:9283771",
        "type": "group",
        "displayName": "产品推进群",
        "enabled": true,
        "skill": "项目推进 skill"
      }
    ]
  }
}
```

校验规则：

- `userAccount` 必填，建议格式为 `^[A-Za-z][A-Za-z0-9_-]{1,31}$`。
- `replyTiming.mode` 只能是 `immediate` 或 `away`。
- 当 `replyTiming.mode = away` 时，`awayMinutes` 必须为 `1-1440` 的整数。
- `defaultSkill` 必填，但允许是前端手工输入的 skill 名称，不要求一定在 skill 列表中。
- `replySuffix` 可为空；为空表示不追加后缀。最大长度建议 200 字符。
- `persistLogs` 为布尔值。
- `llm.provider`、`llm.model` 必填；`apiKeyRef` 只能保存引用，不保存明文。
- `effectiveScopes[].scopeId` 必须唯一，格式为 `group:<id>` 或 `private:<employeeId>`。
- `effectiveScopes[].skill` 可为空；为空时后端使用 `defaultSkill`。

## 5. LLM 配置辅助接口

### `GET /api/llm/options`

用途：提供 LLM 配置下拉候选项。前端仍允许用户手动输入 model。

响应：

```json
{
  "providers": [
    {
      "id": "openai-compatible",
      "label": "OpenAI Compatible",
      "supportsBaseUrl": true,
      "models": [
        {
          "id": "gpt-4.1-mini",
          "label": "gpt-4.1-mini"
        }
      ]
    }
  ],
  "default": {
    "provider": "openai-compatible",
    "model": "gpt-4.1-mini",
    "temperature": 0.2,
    "maxTokens": 2048,
    "timeoutMs": 60000
  }
}
```

### `POST /api/llm/test`

用途：配置保存前或保存后测试 LLM 连通性。这个接口不是首屏必需，但建议实现。

请求：

```json
{
  "provider": "openai-compatible",
  "model": "gpt-4.1-mini",
  "baseUrl": "https://llm.example.internal/v1",
  "apiKeyRef": "secret:digital-life-llm",
  "timeoutMs": 60000
}
```

响应：

```json
{
  "ok": true,
  "latencyMs": 823,
  "detail": "model reachable"
}
```

## 6. Skill 接口

### `GET /api/skills`

用途：获取 skill 候选项，给默认 skill 和会话 skill 输入框提供 datalist。前端必须支持用户输入未出现在列表中的 skill。

响应：

```json
{
  "items": [
    {
      "id": "通用回复 skill",
      "label": "通用回复 skill",
      "source": "local",
      "description": "默认自动回复能力"
    },
    {
      "id": "项目推进 skill",
      "label": "项目推进 skill",
      "source": "local"
    }
  ]
}
```

## 7. 运行态接口

### `GET /api/runtime/status`

用途：定时或实时刷新顶部三个服务状态。返回结构同 `bootstrap.runtime`。

状态枚举：

- `ok`：正常。
- `warning`：可用但需要关注，例如认证即将过期。
- `error`：不可用。
- `paused`：服务被用户暂停。
- `unknown`：暂时无法判断。

### `PUT /api/runtime/auto-reply`

用途：顶部“数字生命 / 暂停/启动”主控按钮。

请求：

```json
{
  "paused": true
}
```

响应：

```json
{
  "autoReplyPaused": true,
  "services": [
    {
      "id": "autoReply",
      "label": "自动回复服务",
      "state": "paused",
      "shortText": "暂停",
      "detail": "自动回复已暂停，轮询仍保持就绪",
      "updatedAt": "2026-07-05T17:12:23.381Z"
    }
  ]
}
```

说明：暂停/启动是运行态控制，不建议写进 `config.json`。服务重启后是否恢复暂停状态由后端自行决定；若需要持久化，可在后端扩展。

## 8. 日志接口

### `GET /api/logs`

用途：获取实时日志窗口。默认返回最新 200 条；用户向上翻时用 `before` 加载更早日志。

查询参数：

- `limit`：默认 200，最大建议 500。
- `before`：游标，例如 `seq:503`，返回该游标之前的日志。
- `query`：关键字，后端应匹配 `message`、`scopeId`、`traceId`、`source`。
- `levels`：可选，逗号分隔，例如 `INFO,WARN,ERROR`。

日志字段说明：

- 最小必填字段：`id`、`sequence`、`timestamp`、`level`、`message`。
- 推荐可选字段：`source`、`scopeId`、`traceId`。前端当前不单独展示这三列，只用于搜索、过滤和排障。
- `source`：日志来源模块，例如 `poller`、`context`、`agent`、`memory`、`policy`、`reply`、`sender`。用于定位日志来自轮询、上下文整理、agent 调用、记忆查询、策略判断、草稿处理还是消息发送。
- `scopeId`：日志关联的会话 ID，格式同配置里的生效对象，例如 `group:9283771` 或 `private:E10428`。全局服务日志可以不返回该字段。
- `traceId`：一次自动回复流程的链路 ID。同一条消息从拉取、整理上下文、调用 skill、生成草稿到发送或等待确认，建议使用同一个 `traceId`，方便排查一次回复为什么慢、为什么失败或为什么没有发送。

响应：

```json
{
  "items": [
    {
      "id": "log_000503",
      "sequence": 503,
      "timestamp": "2026-07-05T17:41:34.000Z",
      "level": "SUCCESS",
      "message": "#503 sent reply to group:9283771",
      "source": "sender",
      "scopeId": "group:9283771",
      "traceId": "trace_abc123"
    }
  ],
  "limit": 200,
  "hasMoreBefore": true,
  "beforeCursor": "seq:503",
  "latestSequence": 520
}
```

排序要求：`items` 按时间从旧到新排序，方便前端直接 append 到日志窗口底部。加载更早日志时，前端会 prepend 并保持当前滚动位置。

日志级别枚举：`DEBUG`、`INFO`、`SUCCESS`、`WARN`、`ERROR`。

### `GET /api/logs/stream`

用途：实时推送新日志，推荐 SSE。

查询参数：

- `afterSequence`：客户端已知的最新日志序号。断线重连时使用。

SSE 事件：

```text
event: log.created
data: {"id":"log_000521","sequence":521,"timestamp":"2026-07-05T17:43:40.000Z","level":"INFO","message":"#521 fetched new messages for group:9283771","source":"poller","scopeId":"group:9283771","traceId":"trace_def456"}

event: runtime.changed
data: {"autoReplyPaused":false,"services":[]}

event: config.changed
data: {"revision":"cfg_00044"}
```

断线策略：前端断线后用 `afterSequence` 重新连接；后端至少应保留最近 1000 条事件或提供 `/logs` 补拉。

## 9. 会话监控接口（可选但建议保留）

当前右侧区域用于配置台；如果后续恢复“关注会话/自动回复内容监控”模块，建议使用以下接口，满足按群聊 ID 或私聊工号聚类展示。

### `GET /api/conversations`

查询参数：

- `enabledOnly`：默认 `true`。
- `query`：匹配群名、私聊人名、`scopeId`、最近消息内容。
- `status`：可选，`processing`、`waitingApproval`、`replied`、`idle`。
- `limit`：默认 50。

响应：

```json
{
  "items": [
    {
      "scopeId": "group:9283771",
      "type": "group",
      "displayName": "产品推进群",
      "enabled": true,
      "status": "processing",
      "pendingMessageCount": 2,
      "skillInUse": "项目推进 skill",
      "lastIncomingMessages": [
        {
          "messageId": "msg_001",
          "senderAccount": "E10001",
          "senderName": "张三",
          "content": "下午能给一个排期吗？",
          "timestamp": "2026-07-05T17:30:00.000Z"
        }
      ],
      "lastReply": {
        "replyId": "reply_001",
        "status": "sent",
        "content": "我建议先走稳妥版本，下午确认依赖后给你明确时间。 -- 数字生命",
        "repliedMessageIds": ["msg_001"],
        "timestamp": "2026-07-05T17:31:10.000Z"
      }
    }
  ]
}
```

## 10. 错误响应

统一错误结构：

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "replyTiming.awayMinutes must be between 1 and 1440",
    "fields": [
      {
        "path": "replyTiming.awayMinutes",
        "message": "must be between 1 and 1440"
      }
    ],
    "requestId": "req_abc123"
  }
}
```

建议错误码：

- `VALIDATION_ERROR`：参数校验失败。
- `CONFIG_REVISION_CONFLICT`：配置 revision 冲突。
- `CONFIG_READ_FAILED`：读取配置失败。
- `CONFIG_WRITE_FAILED`：写配置失败。
- `RUNTIME_CONTROL_FAILED`：暂停/启动失败。
- `WELINK_AUTH_EXPIRED`：WeLinkCLI 认证失效。
- `CODE_AGENT_UNAVAILABLE`：CodeAgent 不可用。
- `LLM_TEST_FAILED`：LLM 连通性测试失败。
- `LOG_STORAGE_UNAVAILABLE`：日志持久化不可用。

## 11. 前端调用流程

1. 页面初始化调用 `GET /api/console/bootstrap`。
2. 渲染顶部状态、日志最近 200 条、配置台表单和 skill 候选项。
3. 建立 `GET /api/logs/stream` SSE 连接，接收 `log.created`、`runtime.changed`、`config.changed`。
4. 用户滚动日志到顶部时调用 `GET /api/logs?before=<beforeCursor>&limit=200`。
5. 用户输入日志搜索词时调用 `GET /api/logs?query=<keyword>&limit=200`，搜索结果仍按旧到新返回。
6. 用户修改配置后前端本地标记“未保存”，点击保存调用 `PUT /api/config`。
7. 用户点击顶部暂停/启动按钮时调用 `PUT /api/runtime/auto-reply`。

## 12. 验收标准

- 首屏接口能在一次请求中返回完整渲染数据。
- 配置保存后返回新 `revision`，前端“未保存”状态清除。
- skill 字段支持候选项，也支持用户手工输入。
- 日志默认只显示最近 200 条；向上加载每次再取 200 条。
- 日志搜索能匹配 `message`、`scopeId`、`traceId`、`source`。
- 顶部状态能区分自动回复服务、WeLinkCLI、CodeAgent。
- 暂停自动回复后，顶部状态应立即显示 `autoReply` 为 `paused`。
- LLM 配置不泄露 API Key 明文。
- `persistLogs = false` 时后端可以只保留运行时窗口日志；`persistLogs = true` 时后端需要将日志落盘并支持历史查询。
