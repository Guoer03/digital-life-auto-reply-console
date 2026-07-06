import { useEffect, useMemo, useRef, useState } from 'react';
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

const serviceStatuses = [
  {
    name: '自动回复服务',
    status: '运行中',
    shortStatus: '运行',
    detail: '轮询正常，最近一次同步在刚刚',
    tone: 'ok',
    icon: Activity
  },
  {
    name: 'WeLinkCLI',
    status: '已认证',
    shortStatus: '认证',
    detail: '认证有效，建议过期前更新授权',
    tone: 'warn',
    icon: ShieldCheck
  },
  {
    name: 'CodeAgent',
    status: '连接正常',
    shortStatus: '正常',
    detail: '最近一次 skill 调用成功',
    tone: 'ok',
    icon: Bot
  }
];

const routeItems = [
  { target: '产品推进群', id: 'group:9283771', type: 'group', enabled: true, skill: '项目推进 skill' },
  { target: '王明', id: 'private:E10428', type: 'private', enabled: true, skill: '客户跟进 skill' },
  { target: '客户问题群', id: 'group:8821006', type: 'group', enabled: true, skill: '' },
  { target: '赵同学', id: 'private:E08319', type: 'private', enabled: false, skill: '' },
  { target: '研发协作群', id: 'group:7710293', type: 'group', enabled: true, skill: '技术澄清 skill' }
];

const skillOptions = [
  '通用回复 skill',
  '项目推进 skill',
  '客户跟进 skill',
  '支持问答 skill',
  '交付沟通 skill',
  '技术澄清 skill'
];

function generateLogs() {
  const levels = ['INFO', 'SUCCESS', 'INFO', 'WARN', 'INFO', 'SUCCESS', 'ERROR'];
  const messages = [
    'fetched new messages for group:9283771',
    'packed recent messages and memory items',
    'skill 项目推进 returned draft',
    'pricing and schedule phrase detected, draft requires approval',
    'draft stored for private:E08319, not sent',
    'sent reply to group:9283771',
    'memory lookup timeout, retry scheduled'
  ];

  return Array.from({ length: 520 }, (_, index) => {
    const serial = index + 1;
    const level = levels[index % levels.length];
    const minute = String(Math.floor(index / 12) % 60).padStart(2, '0');
    const second = String((index * 7) % 60).padStart(2, '0');

    return {
      id: serial,
      time: `09:${minute}:${second}`,
      level,
      message: `#${serial} ${messages[index % messages.length]}`
    };
  });
}

const allLogs = generateLogs();
const LOG_EDGE_THRESHOLD = 24;

function isLogScrolledToBottom(logWindow) {
  return logWindow.scrollHeight - logWindow.scrollTop - logWindow.clientHeight <= LOG_EDGE_THRESHOLD;
}

function App() {
  const [loadedLogCount, setLoadedLogCount] = useState(200);
  const [awayMinutes, setAwayMinutes] = useState('5');
  const [waitForAway, setWaitForAway] = useState(true);
  const [userAccount, setUserAccount] = useState('E06231');
  const [defaultSkill, setDefaultSkill] = useState('通用回复 skill');
  const [replySuffix, setReplySuffix] = useState('');
  const [persistLogs, setPersistLogs] = useState(true);
  const [effectiveScopes, setEffectiveScopes] = useState(routeItems);
  const [isAutoReplyPaused, setIsAutoReplyPaused] = useState(false);
  const [dirty, setDirty] = useState(false);

  const displayedLogs = useMemo(() => {
    return allLogs.slice(Math.max(allLogs.length - loadedLogCount, 0));
  }, [loadedLogCount]);

  const liveServiceStatuses = useMemo(() => {
    return serviceStatuses.map((item) => {
      if (item.name !== '自动回复服务') {
        return item;
      }

      return {
        ...item,
        status: isAutoReplyPaused ? '已暂停' : '运行中',
        shortStatus: isAutoReplyPaused ? '暂停' : '运行',
        detail: isAutoReplyPaused ? '自动回复已暂停，轮询仍保持就绪' : item.detail,
        tone: isAutoReplyPaused ? 'error' : 'ok'
      };
    });
  }, [isAutoReplyPaused]);

  const loadOlderLogs = () => {
    setLoadedLogCount((count) => Math.min(count + 200, allLogs.length));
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

  return (
    <div className="app-shell" data-testid="app-shell" data-theme="moss-control">
      <header className="topbar" data-testid="topbar">
        <button
          className="brand brand-control"
          type="button"
          aria-label={isAutoReplyPaused ? '启动自动回复' : '暂停自动回复'}
          aria-pressed={isAutoReplyPaused}
          onClick={() => setIsAutoReplyPaused((paused) => !paused)}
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
            {liveServiceStatuses.map((item) => (
              <StatusCard key={item.name} item={item} />
            ))}
          </div>
        </section>
      </header>

      <OperationsPage
        displayedLogs={displayedLogs}
        hasOlderLogs={loadedLogCount < allLogs.length}
        loadedLogCount={loadedLogCount}
        loadOlderLogs={loadOlderLogs}
        dirty={dirty}
        userAccount={userAccount}
        waitForAway={waitForAway}
        awayMinutes={awayMinutes}
        defaultSkill={defaultSkill}
        replySuffix={replySuffix}
        persistLogs={persistLogs}
        effectiveScopes={effectiveScopes}
        updateUserAccount={updateUserAccount}
        updateReplyTimingMode={updateReplyTimingMode}
        updateAwayMinutes={updateAwayMinutes}
        updateDefaultSkill={updateDefaultSkill}
        updateReplySuffix={updateReplySuffix}
        togglePersistLogs={togglePersistLogs}
        toggleEffectiveScope={toggleEffectiveScope}
        updateScopeSkill={updateScopeSkill}
        markSaved={() => setDirty(false)}
      />
    </div>
  );
}

function OperationsPage({
  displayedLogs,
  hasOlderLogs,
  loadedLogCount,
  loadOlderLogs,
  dirty,
  userAccount,
  waitForAway,
  awayMinutes,
  defaultSkill,
  replySuffix,
  persistLogs,
  effectiveScopes,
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

  const requestOlderLogs = () => {
    if (!hasOlderLogs || preservingScrollRef.current) {
      return;
    }

    const logWindow = logWindowRef.current;
    if (logWindow) {
      previousScrollHeightRef.current = logWindow.scrollHeight;
    }

    preservingScrollRef.current = true;
    loadOlderLogs();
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
              <input placeholder="搜索日志关键字、groupId、traceId" />
            </label>
            <button type="button" onClick={requestOlderLogs} disabled={!hasOlderLogs}>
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
