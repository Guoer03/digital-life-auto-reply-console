import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  ChevronUp,
  Pause,
  Play,
  Save,
  Search,
  ShieldCheck
} from 'lucide-react';

const API_BASE = '/api';
const DEFAULT_LOG_LIMIT = 200;
const LOG_EDGE_THRESHOLD = 24;

const SERVICE_ICON_BY_ID = {
  autoReply: Activity,
  welinkCli: ShieldCheck,
  codeAgent: Bot
};

const SERVICE_TONE_BY_STATE = {
  ok: 'ok',
  warning: 'warn',
  error: 'error',
  paused: 'error',
  unknown: 'warn'
};

const SERVICE_STATUS_BY_STATE = {
  ok: '运行中',
  warning: '需关注',
  error: '异常',
  paused: '已暂停',
  unknown: '未知'
};

function isLogScrolledToBottom(logWindow) {
  return logWindow.scrollHeight - logWindow.scrollTop - logWindow.clientHeight <= LOG_EDGE_THRESHOLD;
}

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {})
    }
  });

  if (!response.ok) {
    let message = `接口请求失败：${response.status}`;

    try {
      const payload = await response.json();
      message = payload?.error?.message ?? payload?.message ?? message;
    } catch {
      try {
        message = (await response.text()) || message;
      } catch {
        // Keep the status-based message.
      }
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function normalizeService(service) {
  const state = service?.state ?? 'unknown';
  return {
    id: service?.id ?? service?.label ?? 'unknown',
    name: service?.label ?? service?.id ?? '未知服务',
    status: service?.status ?? SERVICE_STATUS_BY_STATE[state] ?? service?.shortText ?? '未知',
    shortStatus: service?.shortText ?? SERVICE_STATUS_BY_STATE[state] ?? '未知',
    detail: service?.detail ?? '',
    tone: SERVICE_TONE_BY_STATE[state] ?? 'warn',
    icon: SERVICE_ICON_BY_ID[service?.id] ?? Activity
  };
}

function mergeServiceStatuses(currentServices, incomingServices) {
  const merged = new Map(currentServices.map((service) => [service.id, service]));
  incomingServices.forEach((service) => merged.set(service.id, service));
  return Array.from(merged.values());
}

function normalizeScope(scope) {
  return {
    target: scope?.displayName ?? scope?.scopeId ?? '',
    id: scope?.scopeId ?? '',
    type: scope?.type ?? (scope?.scopeId?.startsWith('group:') ? 'group' : 'private'),
    enabled: Boolean(scope?.enabled),
    skill: scope?.skill ?? ''
  };
}

function normalizeConfig(config = {}) {
  const replyTiming = config.replyTiming ?? {};
  return {
    revision: config.revision ?? '',
    userAccount: config.userAccount ?? '',
    waitForAway: replyTiming.mode !== 'immediate',
    awayMinutes: String(replyTiming.awayMinutes ?? ''),
    defaultSkill: config.defaultSkill ?? '',
    replySuffix: config.replySuffix ?? '',
    persistLogs: Boolean(config.persistLogs),
    llmConfig: config.llm ?? null,
    effectiveScopes: Array.isArray(config.effectiveScopes)
      ? config.effectiveScopes.map(normalizeScope)
      : []
  };
}

function formatLogTime(log) {
  if (log?.time) {
    return log.time;
  }

  if (!log?.timestamp) {
    return '';
  }

  const parsed = new Date(log.timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return parsed.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

function normalizeLog(log) {
  return {
    id: log?.id ?? log?.sequence ?? `${log?.timestamp ?? 'log'}-${log?.message ?? ''}`,
    sequence: log?.sequence ?? null,
    time: formatLogTime(log),
    level: String(log?.level ?? 'INFO').toUpperCase(),
    message: log?.message ?? ''
  };
}

function normalizeLogPage(logs = {}) {
  return {
    items: Array.isArray(logs.items) ? logs.items.map(normalizeLog) : [],
    hasMoreBefore: Boolean(logs.hasMoreBefore),
    beforeCursor: logs.beforeCursor ?? null,
    latestSequence: logs.latestSequence ?? null,
    limit: logs.limit ?? DEFAULT_LOG_LIMIT
  };
}

function normalizeSkills(skills) {
  if (!Array.isArray(skills)) {
    return [];
  }

  return skills.map((skill) => skill.label ?? skill.id).filter(Boolean);
}

function buildQuery(params) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });

  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

function App() {
  const [revision, setRevision] = useState('');
  const [llmConfig, setLlmConfig] = useState(null);
  const [awayMinutes, setAwayMinutes] = useState('');
  const [waitForAway, setWaitForAway] = useState(false);
  const [userAccount, setUserAccount] = useState('');
  const [defaultSkill, setDefaultSkill] = useState('');
  const [replySuffix, setReplySuffix] = useState('');
  const [persistLogs, setPersistLogs] = useState(false);
  const [effectiveScopes, setEffectiveScopes] = useState([]);
  const [serviceStatuses, setServiceStatuses] = useState([]);
  const [skillOptions, setSkillOptions] = useState([]);
  const [logPage, setLogPage] = useState(() => normalizeLogPage());
  const [logQuery, setLogQuery] = useState('');
  const [isAutoReplyPaused, setIsAutoReplyPaused] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const applyConfig = (config) => {
    const normalizedConfig = normalizeConfig(config);
    setRevision(normalizedConfig.revision);
    setUserAccount(normalizedConfig.userAccount);
    setWaitForAway(normalizedConfig.waitForAway);
    setAwayMinutes(normalizedConfig.awayMinutes);
    setDefaultSkill(normalizedConfig.defaultSkill);
    setReplySuffix(normalizedConfig.replySuffix);
    setPersistLogs(normalizedConfig.persistLogs);
    setLlmConfig(normalizedConfig.llmConfig);
    setEffectiveScopes(normalizedConfig.effectiveScopes);
  };

  const applyRuntime = (runtime, options = {}) => {
    if (typeof runtime?.autoReplyPaused === 'boolean') {
      setIsAutoReplyPaused(runtime.autoReplyPaused);
    }

    if (Array.isArray(runtime?.services)) {
      const nextServices = runtime.services.map(normalizeService);
      setServiceStatuses((currentServices) =>
        options.merge ? mergeServiceStatuses(currentServices, nextServices) : nextServices
      );
    }
  };

  const loadLogs = async ({ before, query = logQuery } = {}) => {
    const payload = await requestJson(
      `/logs${buildQuery({ limit: DEFAULT_LOG_LIMIT, before, query })}`
    );
    const nextPage = normalizeLogPage(payload);

    setLogPage((currentPage) => {
      if (before) {
        return {
          ...nextPage,
          items: [...nextPage.items, ...currentPage.items],
          latestSequence: currentPage.latestSequence ?? nextPage.latestSequence
        };
      }

      return nextPage;
    });

    return nextPage;
  };

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        setIsBootstrapping(true);
        setErrorMessage('');
        const payload = await requestJson('/console/bootstrap');

        if (cancelled) {
          return;
        }

        applyConfig(payload?.config);
        applyRuntime(payload?.runtime);
        setSkillOptions(normalizeSkills(payload?.skills));
        setLogPage(normalizeLogPage(payload?.logs));
        setDirty(false);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error.message || '加载管理台数据失败');
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isBootstrapping || logPage.latestSequence == null || typeof EventSource === 'undefined') {
      return undefined;
    }

    const events = new EventSource(
      `${API_BASE}/logs/stream${buildQuery({ afterSequence: logPage.latestSequence })}`
    );

    events.addEventListener('log.created', (event) => {
      const log = normalizeLog(JSON.parse(event.data));
      setLogPage((currentPage) => ({
        ...currentPage,
        items: [...currentPage.items, log].slice(-DEFAULT_LOG_LIMIT),
        latestSequence: log.sequence ?? currentPage.latestSequence
      }));
    });

    events.addEventListener('runtime.changed', (event) => {
      applyRuntime(JSON.parse(event.data), { merge: true });
    });

    events.addEventListener('config.changed', async () => {
      try {
        const payload = await requestJson('/config');
        applyConfig(payload?.config ?? payload);
        setDirty(false);
      } catch (error) {
        setErrorMessage(error.message || '刷新配置失败');
      }
    });

    events.onerror = () => {
      events.close();
    };

    return () => {
      events.close();
    };
  }, [isBootstrapping]);

  const updateDefaultSkill = (event) => {
    setDefaultSkill(event.target.value);
    setDirty(true);
  };

  const updateReplySuffix = (event) => {
    setReplySuffix(event.target.value);
    setDirty(true);
  };

  const togglePersistLogs = () => {
    setPersistLogs((enabled) => !enabled);
    setDirty(true);
  };

  const toggleEffectiveScope = (id) => {
    setEffectiveScopes((items) =>
      items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
    setDirty(true);
  };

  const updateScopeSkill = (id, skill) => {
    setEffectiveScopes((items) =>
      items.map((item) => (item.id === id ? { ...item, skill } : item))
    );
    setDirty(true);
  };

  const updateAwayMinutes = (event) => {
    setAwayMinutes(event.target.value);
    setDirty(true);
  };

  const updateReplyTimingMode = (shouldWaitForAway) => {
    setWaitForAway(shouldWaitForAway);
    setDirty(true);
  };

  const updateUserAccount = (event) => {
    setUserAccount(event.target.value);
    setDirty(true);
  };

  const toggleAutoReplyPaused = async () => {
    const nextPaused = !isAutoReplyPaused;

    try {
      setErrorMessage('');
      const payload = await requestJson('/runtime/auto-reply', {
        method: 'PUT',
        body: JSON.stringify({ paused: nextPaused })
      });
      applyRuntime(payload, { merge: true });
    } catch (error) {
      setErrorMessage(error.message || '切换自动回复状态失败');
    }
  };

  const saveConfig = async () => {
    try {
      setErrorMessage('');
      const payload = await requestJson('/config', {
        method: 'PUT',
        body: JSON.stringify({
          revision,
          userAccount,
          replyTiming: {
            mode: waitForAway ? 'away' : 'immediate',
            awayMinutes: Number(awayMinutes)
          },
          defaultSkill,
          replySuffix,
          persistLogs,
          llm: llmConfig,
          effectiveScopes: effectiveScopes.map((item) => ({
            scopeId: item.id,
            type: item.type,
            displayName: item.target,
            enabled: item.enabled,
            skill: item.skill
          }))
        })
      });

      applyConfig(payload?.config ?? payload);
      setDirty(false);
    } catch (error) {
      setErrorMessage(error.message || '保存配置失败');
    }
  };

  const loadOlderLogs = async () => {
    if (!logPage.hasMoreBefore || !logPage.beforeCursor) {
      return;
    }

    try {
      setErrorMessage('');
      await loadLogs({ before: logPage.beforeCursor });
    } catch (error) {
      setErrorMessage(error.message || '加载更早日志失败');
    }
  };

  const updateLogQuery = async (event) => {
    const nextQuery = event.target.value;
    setLogQuery(nextQuery);

    try {
      setErrorMessage('');
      await loadLogs({ query: nextQuery });
    } catch (error) {
      setErrorMessage(error.message || '搜索日志失败');
    }
  };

  return (
    <div className="app-shell" data-testid="app-shell" data-theme="moss-control">
      <header className="topbar" data-testid="topbar">
        <button
          className="brand brand-control"
          type="button"
          aria-label={isAutoReplyPaused ? '启动自动回复' : '暂停自动回复'}
          aria-pressed={isAutoReplyPaused}
          onClick={toggleAutoReplyPaused}
          disabled={isBootstrapping}
        >
          <span className="brand-mark" aria-hidden="true" />
          <strong>数字生命</strong>
          <span className="brand-action" aria-hidden="true">
            {isAutoReplyPaused ? <Play size={13} /> : <Pause size={13} />}
            {isAutoReplyPaused ? '启动' : '暂停'}
          </span>
        </button>

        <section className="top-status" aria-label="数字生命运行态" data-density="compact">
          <div className="service-items">
            {serviceStatuses.map((item) => (
              <StatusCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      </header>

      {errorMessage && (
        <div className="error-banner" role="alert">
          {errorMessage}
        </div>
      )}

      <OperationsPage
        displayedLogs={logPage.items}
        hasOlderLogs={logPage.hasMoreBefore}
        loadedLogCount={logPage.items.length}
        loadOlderLogs={loadOlderLogs}
        logQuery={logQuery}
        updateLogQuery={updateLogQuery}
        isBootstrapping={isBootstrapping}
        dirty={dirty}
        userAccount={userAccount}
        waitForAway={waitForAway}
        awayMinutes={awayMinutes}
        defaultSkill={defaultSkill}
        replySuffix={replySuffix}
        persistLogs={persistLogs}
        effectiveScopes={effectiveScopes}
        skillOptions={skillOptions}
        updateUserAccount={updateUserAccount}
        updateReplyTimingMode={updateReplyTimingMode}
        updateAwayMinutes={updateAwayMinutes}
        updateDefaultSkill={updateDefaultSkill}
        updateReplySuffix={updateReplySuffix}
        togglePersistLogs={togglePersistLogs}
        toggleEffectiveScope={toggleEffectiveScope}
        updateScopeSkill={updateScopeSkill}
        markSaved={saveConfig}
      />
    </div>
  );
}

function OperationsPage({
  displayedLogs,
  hasOlderLogs,
  loadedLogCount,
  loadOlderLogs,
  logQuery,
  updateLogQuery,
  isBootstrapping,
  dirty,
  userAccount,
  waitForAway,
  awayMinutes,
  defaultSkill,
  replySuffix,
  persistLogs,
  effectiveScopes,
  skillOptions,
  updateUserAccount,
  updateReplyTimingMode,
  updateAwayMinutes,
  updateDefaultSkill,
  updateReplySuffix,
  togglePersistLogs,
  toggleEffectiveScope,
  updateScopeSkill,
  markSaved
}) {
  const logWindowRef = useRef(null);
  const previousScrollHeightRef = useRef(0);
  const preservingScrollRef = useRef(false);
  const [isLogAutoScrollPaused, setIsLogAutoScrollPaused] = useState(false);

  const requestOlderLogs = async () => {
    if (!hasOlderLogs || preservingScrollRef.current) {
      return;
    }

    const logWindow = logWindowRef.current;
    if (logWindow) {
      previousScrollHeightRef.current = logWindow.scrollHeight;
    }

    preservingScrollRef.current = true;
    try {
      await loadOlderLogs();
    } catch {
      preservingScrollRef.current = false;
    }
  };

  useEffect(() => {
    const logWindow = logWindowRef.current;
    if (!logWindow) {
      preservingScrollRef.current = false;
      return;
    }

    if (preservingScrollRef.current) {
      const scrollDelta = logWindow.scrollHeight - previousScrollHeightRef.current;
      logWindow.scrollTop += Math.max(scrollDelta, 0);
      preservingScrollRef.current = false;
      return;
    }

    if (!isLogAutoScrollPaused) {
      logWindow.scrollTop = logWindow.scrollHeight;
    }
  }, [displayedLogs.length, isLogAutoScrollPaused]);

  const handleLogScroll = (event) => {
    const logWindow = event.currentTarget;

    setIsLogAutoScrollPaused(!isLogScrolledToBottom(logWindow));

    if (logWindow.scrollTop <= LOG_EDGE_THRESHOLD) {
      requestOlderLogs();
    }
  };

  return (
    <main className="page-shell ops-page" data-layout="single-screen" data-testid="ops-workbench">
      <section className="ops-layout">
        <section className="log-pane">
          <div className="section-head">
            <div>
              <h2>实时日志</h2>
              <span data-testid="log-window-summary">
                当前窗口：最近 200 条。已加载 {loadedLogCount} 条。
              </span>
            </div>
          </div>

          <div className="log-toolbar">
            <label className="search-box">
              <Search size={15} />
              <input
                value={logQuery}
                onChange={updateLogQuery}
                placeholder="搜索日志关键字、groupId、traceId"
              />
            </label>
            <button type="button" onClick={requestOlderLogs} disabled={!hasOlderLogs || isBootstrapping}>
              <ChevronUp size={15} /> 加载更早日志
            </button>
          </div>

          <div
            className="log-window"
            data-auto-scroll={isLogAutoScrollPaused ? 'paused' : 'following'}
            data-testid="log-window"
            ref={logWindowRef}
            onScroll={handleLogScroll}
          >
            <div className="load-older-hint">
              {hasOlderLogs ? '滚动到顶部时自动加载更早 200 条，并保持当前位置' : '已显示全部日志'}
            </div>
            <div className="log-header">
              <span>时间</span>
              <span>级别</span>
              <span>消息</span>
            </div>
            {displayedLogs.map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </div>
        </section>

        <ConfigPane
          dirty={dirty}
          userAccount={userAccount}
          waitForAway={waitForAway}
          awayMinutes={awayMinutes}
          defaultSkill={defaultSkill}
          replySuffix={replySuffix}
          persistLogs={persistLogs}
          effectiveScopes={effectiveScopes}
          skillOptions={skillOptions}
          updateUserAccount={updateUserAccount}
          updateReplyTimingMode={updateReplyTimingMode}
          updateAwayMinutes={updateAwayMinutes}
          updateDefaultSkill={updateDefaultSkill}
          updateReplySuffix={updateReplySuffix}
          togglePersistLogs={togglePersistLogs}
          toggleEffectiveScope={toggleEffectiveScope}
          updateScopeSkill={updateScopeSkill}
          markSaved={markSaved}
        />
      </section>
    </main>
  );
}

function StatusCard({ item }) {
  const Icon = item.icon;
  return (
    <article className="status-card" aria-label={`${item.name}：${item.status}`} title={`${item.name}：${item.status}`}>
      <span className={`status-lamp ${item.tone}`} />
      <Icon size={22} />
      <span className="status-copy">
        <strong>{item.name}</strong>
        <span>{item.shortStatus}</span>
      </span>
    </article>
  );
}

function LogRow({ log }) {
  const levelClass = log.level.toLowerCase();
  return (
    <div className="log-row" data-testid="log-row">
      <span>{log.time}</span>
      <span className={`level ${levelClass}`}>
        <i /> {log.level}
      </span>
      <span className="message">{log.message}</span>
    </div>
  );
}

function ConfigPane({
  dirty,
  userAccount,
  waitForAway,
  awayMinutes,
  defaultSkill,
  replySuffix,
  persistLogs,
  effectiveScopes,
  skillOptions,
  updateUserAccount,
  updateReplyTimingMode,
  updateAwayMinutes,
  updateDefaultSkill,
  updateReplySuffix,
  togglePersistLogs,
  toggleEffectiveScope,
  updateScopeSkill,
  markSaved
}) {
  return (
    <section className="config-pane" data-layout="side-pane" data-testid="config-workbench">
      <section className="config-commandbar" aria-label="配置状态">
        <div className="config-command-main">
          <strong className="config-pane-title">配置台</strong>
          <span className={`config-save-state ${dirty ? 'warn' : 'ok'}`}>
            <span className={`status-lamp ${dirty ? 'warn' : 'ok'}`} />
            {dirty ? '未保存' : '已保存'}
          </span>
        </div>
        <div className="config-command-actions">
          <button className="solid" type="button" onClick={markSaved}>
            <Save size={15} /> 保存
          </button>
        </div>
      </section>

      <section className="config-workspace" aria-label="全局配置">
        <section className="quick-config">
          <label className="field-stack compact-field">
            <span>工号</span>
            <input aria-label="userAccount" value={userAccount} onChange={updateUserAccount} />
          </label>

          <label className="field-stack compact-field">
            <span>默认 skill</span>
            <SkillInput
              ariaLabel="默认使用的 skill"
              value={defaultSkill}
              onChange={updateDefaultSkill}
              placeholder="选择或输入"
            />
          </label>

          <label className="field-stack suffix-field">
            <span>回复后缀</span>
            <input
              aria-label="回复后缀"
              value={replySuffix}
              onChange={updateReplySuffix}
              placeholder="不填写则不追加"
            />
          </label>

          <datalist id="skill-options">
            {skillOptions.map((skill) => (
              <option key={skill} value={skill} />
            ))}
          </datalist>

          <div className="runtime-options">
            <div className="reply-timing" data-disabled={!waitForAway}>
              <span className="control-label">回复时机</span>
              <div className="timing-mode" role="group" aria-label="回复时机">
                <button
                  className="mode-button"
                  type="button"
                  aria-pressed={!waitForAway}
                  onClick={() => updateReplyTimingMode(false)}
                >
                  立即
                </button>
                <button
                  className="mode-button"
                  type="button"
                  aria-pressed={waitForAway}
                  onClick={() => updateReplyTimingMode(true)}
                >
                  离开后
                </button>
              </div>
              <label className="input-with-unit inline-minutes" data-disabled={!waitForAway}>
                <span className="sr-only">离开多久后开始自动回复</span>
                <input
                  aria-label="离开多久后开始自动回复"
                  disabled={!waitForAway}
                  inputMode="numeric"
                  value={awayMinutes}
                  onChange={updateAwayMinutes}
                />
                <em>分钟</em>
              </label>
            </div>

            <div className="log-persistence">
              <span className="control-label">日志持久化</span>
              <SwitchControl
                checked={persistLogs}
                label="日志持久化"
                onChange={togglePersistLogs}
                checkedText="开启"
                uncheckedText="关闭"
              />
            </div>
          </div>
        </section>

        <section className="route-workbench" aria-label="生效对象">
          <div className="route-header">
            <h2>会话</h2>
          </div>

          <div className="scope-list" data-testid="effective-scope-list">
            {effectiveScopes.map((item) => (
              <EffectiveScopeRow
                key={item.id}
                item={item}
                defaultSkill={defaultSkill}
                toggleEffectiveScope={toggleEffectiveScope}
                updateScopeSkill={updateScopeSkill}
              />
            ))}
          </div>
        </section>
      </section>
    </section>
  );
}

function EffectiveScopeRow({ item, defaultSkill, toggleEffectiveScope, updateScopeSkill }) {
  return (
    <div className={`scope-row ${item.enabled ? '' : 'disabled'}`}>
      <SwitchControl
        checked={item.enabled}
        label={`${item.target} 自动回复`}
        onChange={() => toggleEffectiveScope(item.id)}
        checkedText="启用"
        uncheckedText="停用"
        showText={false}
      />

      <div className="identity scope-identity">
        <strong>{item.target}</strong>
        <span>{item.id}</span>
      </div>

      <label className="scope-skill">
        <SkillInput
          ariaLabel={`${item.target} skill`}
          value={item.skill}
          disabled={!item.enabled}
          onChange={(event) => updateScopeSkill(item.id, event.target.value)}
          placeholder="使用默认 skill"
        />
      </label>
    </div>
  );
}

function SkillInput({ ariaLabel, value, onChange, disabled = false, placeholder }) {
  return (
    <input
      aria-label={ariaLabel}
      className="skill-input"
      disabled={disabled}
      list="skill-options"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
    />
  );
}

function SwitchControl({ checked, label, onChange, checkedText, uncheckedText, showText = true }) {
  return (
    <button
      className={`switch-control ${showText ? '' : 'switch-icon-only'}`}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
    >
      <span className="switch-track" aria-hidden="true" />
      {showText && <span className="switch-text">{checked ? checkedText : uncheckedText}</span>}
    </button>
  );
}

export default App;
