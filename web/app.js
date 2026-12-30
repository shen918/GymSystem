const { useState: state, useEffect: effect } = React;
const roles = ['', '会员', '教练', '管理员'], status = ['', '已预约', '已取消', '已完成', '缺席'];
const money = x => '¥' + (x / 100).toFixed(2), date = x => x?.slice(0, 10) || '—', time = x => x?.slice(11, 16) || '—', fmt = x => x ? date(x) + ' ' + time(x) : '—';
const when = s => fmt(s.start_at) + ' – ' + time(s.end_at);
const field = (key, title, type = 'text', val = '', opts = {}) => ({ key, title, type, val, ...opts });
const select = (key, title, items, val = '') => field(key, title, items, val);
const names = rows => rows.filter(r => r.enabled).map(r => [r.id, r.name]);
// GitHub Pages is hosted separately from the Render API; override this value in index.html.
const API_BASE_URL = (globalThis.GYM_API_BASE_URL || 'https://gym-system-api.onrender.com/api').replace(/\/+$/, '');
async function api(path, data) {
    const r = await fetch(API_BASE_URL + '/' + path, data === undefined ? { credentials: 'include' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(data) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
        let e = Error(typeof body.detail === 'string' ? body.detail : '请求失败，请核对输入或检查服务');
        e.status = r.status;
        throw e;
    }
    return body;
}
function Brand() { return React.createElement("div", { className: "brand" },
    React.createElement("svg", { width: "34", height: "30", viewBox: "0 0 38 32", "aria-hidden": "true" },
        React.createElement("g", { stroke: "currentColor", strokeWidth: "3.6", strokeLinecap: "round" },
            React.createElement("path", { d: "M2 16h34M5 10v12M10 5v22M28 5v22M33 10v12" }))),
    "\u5065\u8EAB\u4FF1\u4E50\u90E8\u7BA1\u7406\u7CFB\u7EDF"); }
function Cell({ value }) {
    const tones = { '已预约': 'positive', '已完成': 'positive', '正常': 'positive', '已开课': 'positive', '已取消': 'negative', '缺席': 'negative', '停用': 'negative', '已撤下': 'muted', '已满': 'warning' };
    const tone = typeof value === 'string' ? tones[value] : '';
    return React.createElement("td", null, tone ? React.createElement("span", { className: 'status ' + tone }, value) : value ?? '—');
}
function Table({ cols, rows, empty = '暂无记录' }) {
    return React.createElement("div", { className: "table" },
        React.createElement("table", null,
            React.createElement("thead", null,
                React.createElement("tr", null, cols.split('|').map((x, i) => React.createElement("th", { key: i }, x)))),
            React.createElement("tbody", null, rows.length ? rows.map((r, i) => React.createElement("tr", { key: i }, r.map((v, k) => React.createElement(Cell, { key: k, value: v })))) : React.createElement("tr", null,
                React.createElement("td", { colSpan: "20", className: "blank" }, empty)))));
}
function Stats({ items }) { return React.createElement("div", { className: "stats" }, items.map(([t, x]) => React.createElement("div", { key: t },
    React.createElement("span", { className: "sub" }, t),
    React.createElement("strong", null, x)))); }
function Input({ f }) {
    const { key, title, type, val, optional, ...rest } = f;
    const props = { name: key, defaultValue: val, required: !optional, ...rest };
    return React.createElement("label", null,
        title,
        Array.isArray(type) ? React.createElement("select", { ...props },
            React.createElement("option", { value: "" }, optional ? '不关联' : '请选择'),
            type.map(([k, t]) => React.createElement("option", { value: k, key: k }, t))) : type === 'textarea' ? React.createElement("textarea", { rows: 3, ...props }) : React.createElement("input", { type: type, ...props }));
}
function Dialog({ modal, close, busy }) {
    const submit = e => { e.preventDefault(); modal.action(Object.fromEntries(new FormData(e.currentTarget))); };
    return React.createElement("div", { className: "overlay" },
        React.createElement("form", { className: "dialog", role: "dialog", onSubmit: submit },
            React.createElement("h2", null, modal.title),
            modal.text && React.createElement("p", null, modal.text),
            modal.fields?.map(f => React.createElement(Input, { f: f, key: f.key })),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { type: "button", onClick: close }, "\u8FD4\u56DE"),
                React.createElement("button", { className: "primary", disabled: busy }, modal.ok || '确认保存'))));
}
function Filter({ title, value, set, items, all = '全部' }) {
    return React.createElement("label", null,
        title,
        React.createElement("select", { value: value, onChange: e => set(e.target.value) },
            all && React.createElement("option", { value: "" }, all),
            items.map(([k, t]) => React.createElement("option", { key: k, value: k }, t))));
}
function Login({ run, busy }) {
    const [reg, set] = state(false);
    function go(e) { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); run(async () => { if (reg)
        await api('register', d); await api('login', d); }); }
    return React.createElement("section", { className: "cover" },
        React.createElement(Brand, null),
        React.createElement("form", { onSubmit: go },
            React.createElement("div", { className: "row" },
                React.createElement("h1", null, reg ? '会员注册' : '用户登录'),
                React.createElement("button", { type: "button", className: "link", onClick: () => set(!reg) }, reg ? '返回登录' : '注册会员')),
            reg && React.createElement("label", null,
                "\u59D3\u540D",
                React.createElement("input", { name: "name", required: true, maxLength: 32 })),
            React.createElement("label", null,
                "\u8D26\u53F7",
                React.createElement("input", { required: true, name: "login", placeholder: reg ? '3至32位字母、数字或下划线' : '请输入账号', autoComplete: "username" })),
            React.createElement("label", null,
                "\u5BC6\u7801",
                React.createElement("input", { name: "password", required: true, type: "password", placeholder: reg ? '至少8位' : '请输入密码', autoComplete: reg ? 'new-password' : 'current-password' })),
            React.createElement("button", { disabled: busy, className: "primary" }, reg ? '注册并登录' : '登录'),
            React.createElement("small", null, "\u767B\u5F55\u540E\u6309\u8D26\u53F7\u8EAB\u4EFD\u8FDB\u5165\u5BF9\u5E94\u9875\u9762\u3002")),
        React.createElement("div", { className: "sub" },
            "\u8BFE\u7A0B\u6F14\u793A\u8D26\u53F7\u3000\u4F1A\u5458 member\u3000\u6559\u7EC3 coach\u3000\u7BA1\u7406\u5458 admin",
            React.createElement("br", null),
            "\u521D\u59CB\u5BC6\u7801\u3000Gym12345"));
}
function Plans({ s, ask }) {
    const card = s.cards[0], valid = card && card.end_at > s.time;
    function order(p) { const no = crypto.randomUUID(); ask('确认模拟缴费', 'pay', { plan_id: p.id, amount: p.price, order_no: no }, p.name + '　' + money(p.price) + '\n' + (valid ? '从当前卡到期时间开始续期。' : '本次付款后立即生效。') + '不会发生真实扣款。', '确认缴费'); }
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "panel" },
            React.createElement("h3", null, valid ? '当前会员卡有效' : '当前无有效会员卡'),
            card && React.createElement("p", null,
                "\u6700\u8FD1\u4E00\u6B21\u8D2D\u4E70\u3000",
                card.plan,
                "\u3000\u6709\u6548\u671F\u81F3 ",
                fmt(card.end_at)),
            React.createElement("span", { className: "sub" }, "\u5361\u5185\u5305\u542B\u56E2\u8BFE\u53CA\u79C1\u6559\u3002\u7EED\u8D39\u5929\u6570\u6309\u539F\u6709\u6548\u671F\u987A\u5EF6\u3002")),
        React.createElement("h2", null, "\u9009\u62E9\u5361\u79CD"),
        React.createElement("div", { className: "grid" }, s.plans.map(p => React.createElement("div", { key: p.id, className: "panel" },
            React.createElement("h3", null, p.name),
            React.createElement("div", { className: "price" }, money(p.price)),
            React.createElement("p", { className: "sub" },
                "\u6709\u6548\u671F ",
                p.days,
                " \u5929"),
            React.createElement("button", { className: "primary", onClick: () => order(p) }, valid ? '续费' : '办理会员卡')))),
        React.createElement(Payments, { s: s }));
}
function Payments({ s }) {
    return React.createElement(React.Fragment, null,
        React.createElement("h2", null, "\u7F34\u8D39\u8BB0\u5F55"),
        React.createElement(Table, { cols: "\u7F34\u8D39\u65F6\u95F4|\u4F1A\u5458|\u5361\u79CD|\u91D1\u989D|\u5230\u671F\u65F6\u95F4|\u8BA2\u5355\u53F7", rows: s.payments.map(x => [fmt(x.paid_at), x.member, x.plan, money(x.amount), fmt(x.end_at), x.order_no]) }));
}
function Slots({ s, ask, post, go, open }) {
    const [day, setDay] = state(''), [project, setProject] = state(''), [coach, setCoach] = state(''), [kind, setKind] = state('');
    const r = s.user.role, member = r === 1, admin = r === 3, today = date(s.time);
    const items = k => [...new Set(s.slots.map(x => x[k]))].map(n => [n, n]);
    const list = s.slots.filter(x => (!day || date(x.start_at) === day) && (!project || x.project === project) && (!coach || x.coach === coach) && (!kind || x.kind == kind));
    const until = s.cards?.[0]?.end_at, checked = s.checkins?.find(x => x.biz_date === today);
    const book = x => s.bookings.find(b => b.session_id === x.id && b.status === 1);
    function action(x) {
        if (admin)
            return x.enabled && x.start_at > s.time ? React.createElement("button", { onClick: () => ask('撤下场次', 'manage/slots', { id: x.id, toggle: true }, x.project + '　' + when(x)) }, "\u64A4\u4E0B") : x.enabled ? '已开课' : '已撤下';
        if (!member)
            return React.createElement("button", { onClick: () => go('学员预约', x.id) }, "\u67E5\u770B\u540D\u5355");
        if (x.start_at <= s.time)
            return '已开课';
        if (book(x))
            return React.createElement("button", { onClick: () => ask('取消预约', 'cancel', { id: book(x).id }, x.project + '　' + when(x), '确定取消') }, "\u53D6\u6D88\u9884\u7EA6");
        return React.createElement("button", { className: "primary", disabled: !x.remaining, onClick: () => ask('确认预约', 'bookings', { session_id: x.id }, x.project + '　' + x.coach + '教练\n' + when(x) + '　' + x.room, '提交预约') }, x.remaining ? (x.kind === 1 ? '预约团课' : '预约私教') : '已满');
    }
    return React.createElement(React.Fragment, null,
        member && React.createElement("div", { className: "panel row" },
            React.createElement("div", null,
                React.createElement("h3", null, until && until > s.time ? '会员卡有效至 ' + fmt(until) : '请先办理会员卡'),
                React.createElement("span", { className: "sub" }, checked ? '今日打卡时间 ' + time(checked.check_time) : '到店后请打卡，每天记录一次。')),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { onClick: () => go('会员卡') }, "\u529E\u5361\u4E0E\u7EED\u8D39"),
                React.createElement("button", { disabled: !!checked, className: "primary", onClick: () => post('checkins', {}) }, checked ? '今日已打卡' : '到店打卡'))),
        admin && React.createElement("button", { className: "primary", onClick: open }, "\u65B0\u589E\u573A\u6B21"),
        React.createElement("div", { className: "filters" },
            React.createElement("label", null,
                "\u4E0A\u8BFE\u65E5\u671F",
                React.createElement("input", { type: "date", value: day, onChange: e => setDay(e.target.value) })),
            React.createElement(Filter, { title: "\u8BFE\u7A0B\u7C7B\u578B", value: kind, set: setKind, items: [[1, '团课'], [2, '私教']] }),
            React.createElement(Filter, { title: "\u5065\u8EAB\u9879\u76EE", value: project, set: setProject, items: items('project') }),
            r !== 2 && React.createElement(Filter, { title: "\u6559\u7EC3", value: coach, set: setCoach, items: items('coach') }),
            React.createElement("button", { onClick: () => { setDay(''); setCoach(''); setKind(''); setProject(''); } }, "\u91CD\u7F6E")),
        React.createElement(Table, { cols: "\u4E0A\u8BFE\u65F6\u95F4|\u9879\u76EE|\u7C7B\u578B|\u6559\u7EC3|\u573A\u5730|\u4F59\u4F4D / \u5BB9\u91CF|\u64CD\u4F5C", empty: "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u573A\u6B21", rows: list.map(x => [when(x), x.project, x.kind === 1 ? '团课' : '私教', x.coach, x.room, x.remaining + ' / ' + x.capacity, action(x)]) }));
}
function Bookings({ s, ask, form, slot }) {
    const [which, set] = state(slot || ''), [st, setSt] = state(''), [day, setDay] = state('');
    const r = s.user.role;
    const list = s.bookings.filter(b => (!which || which == b.session_id) && (!st || b.status == st) && (!day || date(b.start_at) === day));
    function buttons(b) {
        if (b.status !== 1)
            return b.note || '—';
        if (r === 1 && b.start_at > s.time)
            return React.createElement("button", { onClick: () => ask('取消预约', 'cancel', { id: b.id }, when(b) + ' ' + b.project, '确定取消') }, "\u53D6\u6D88\u9884\u7EA6");
        if (r !== 2)
            return '—';
        if (b.end_at > s.time)
            return '下课后登记';
        return React.createElement("div", { className: "actions" },
            React.createElement("button", { disabled: !b.check_time, onClick: () => form('登记指导记录', 'training', [field('start_at', '实际开始', 'datetime-local', b.start_at), field('end_at', '实际结束', 'datetime-local', b.end_at), field('note', '训练内容', 'textarea', '', { maxLength: 200 })], { id: b.id }, b.member + '　' + b.project) }, "\u767B\u8BB0\u6307\u5BFC"),
            React.createElement("button", { onClick: () => ask('确认缺席', 'training', { id: b.id, absent: true }, b.member + '　' + when(b), '登记缺席') }, "\u7F3A\u5E2D"));
    }
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "filters" },
            React.createElement("label", null,
                "\u4E0A\u8BFE\u65E5\u671F",
                React.createElement("input", { type: "date", value: day, onChange: e => setDay(e.target.value) })),
            React.createElement(Filter, { title: "\u9884\u7EA6\u72B6\u6001", value: st, set: setSt, items: status.slice(1).map((v, i) => [i + 1, v]) }),
            r === 2 && React.createElement(Filter, { title: "\u6307\u5B9A\u573A\u6B21", value: which, set: set, items: s.slots.map(x => [x.id, fmt(x.start_at) + ' ' + x.project]) }),
            React.createElement("button", { onClick: () => { set(''); setSt(''); setDay(''); } }, "\u91CD\u7F6E")),
        React.createElement(Table, { cols: "\u4E0A\u8BFE\u65F6\u95F4|\u9879\u76EE|\u4F1A\u5458|\u6559\u7EC3|\u6253\u5361|\u72B6\u6001|\u64CD\u4F5C / \u8BAD\u7EC3\u5185\u5BB9", rows: list.map(b => [when(b), b.project, b.member, b.coach, time(b.check_time), status[b.status], buttons(b)]) }));
}
const configs = {
    '人员管理': ['accounts', '人员', '账号|姓名|身份|卡到期时间', x => [x.login, x.name, roles[x.role], x.role === 1 ? fmt(x.expiry) : '—']],
    '卡种管理': ['plans', '卡种', '卡种|有效天数|金额', x => [x.name, x.days, money(x.price)]],
    '项目管理': ['projects', '项目', '名称|课程类型', x => [x.name, x.kind === 1 ? '团课' : '私教']],
    '场地管理': ['rooms', '场地', '名称|人数上限', x => [x.name, x.capacity]],
    '器械管理': ['equipment', '器械', '资产编号|名称|所属场地', (x, s) => [x.asset_no, x.name, s.rooms.find(r => r.id === x.room_id)?.name]]
};
const num = { min: 1, max: 999 }, cash = { min: 0.01, max: 999999, step: '0.01' };
function Manage({ s, page, form, post, ask }) {
    const [search, set] = state('');
    const [k, n, cols, cells] = configs[page];
    function edit(x = {}) {
        const fs = [field('name', k === 'accounts' ? '姓名' : '名称', 'text', x.name, { maxLength: 32 })];
        if (k === 'accounts' && !x.id)
            fs.push(select('role', '身份', [[1, '会员'], [2, '教练']]), field('login', '登录账号'), field('password', '初始密码（至少8位）', 'password'));
        if (k === 'rooms')
            fs.push(field('capacity', '容纳人数', 'number', x.capacity, num));
        if (k === 'equipment')
            fs.push(field('asset_no', '资产编号', 'text', x.asset_no), select('room_id', '所属场地', names(s.rooms), x.room_id));
        if (k === 'plans')
            fs.push(field('days', '有效天数', 'number', x.days, { min: 1, max: 3650 }), field('price', '售价（元）', 'number', x.price ? x.price / 100 : '', cash));
        if (k === 'projects' && !x.id)
            fs.push(select('kind', '课程类型', [[1, '团课'], [2, '私教']]));
        form((x.id ? '编辑' : '新增') + n, 'manage/' + k, fs, { id: x.id });
    }
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "filters" },
            React.createElement("label", null,
                "\u5173\u952E\u5B57",
                React.createElement("input", { value: search, placeholder: '搜索' + n, onChange: e => set(e.target.value) })),
            React.createElement("button", { className: "primary", onClick: () => edit() },
                "\u65B0\u589E",
                n)),
        React.createElement(Table, { cols: cols + '|状态|操作', rows: s[k].filter(x => cells(x, s).join(' ').toLowerCase().includes(search.toLowerCase())).map(x => {
                const on = x.enabled ?? x.status;
                return [...cells(x, s), on ? '正常' : k === 'equipment' ? '维护中' : '停用', x.role === 3 ? '—' : React.createElement("div", { className: "actions" },
                        React.createElement("button", { onClick: () => edit(x) }, "\u7F16\u8F91"),
                        React.createElement("button", { onClick: () => ask((on ? '停用' : '启用') + n, 'manage/' + k, { id: x.id, toggle: true }, x.name) }, on ? '停用' : '启用'))];
            }) }));
}
function Finance({ s, form }) {
    return React.createElement(React.Fragment, null,
        React.createElement("button", { className: "primary", onClick: () => form('登记支出', 'expense', [field('reason', '支出用途'), field('amount', '金额（元）', 'number', '', cash), { ...select('asset_id', '维修器械（选填）', s.equipment.map(x => [x.id, x.asset_no + ' ' + x.name])), optional: true }]) }, "\u767B\u8BB0\u652F\u51FA"),
        React.createElement(Payments, { s: s }),
        React.createElement("h2", null, "\u652F\u51FA\u8BB0\u5F55"),
        React.createElement(Table, { cols: "\u65F6\u95F4|\u7528\u9014|\u5668\u68B0\u7F16\u53F7|\u91D1\u989D|\u7ECF\u529E\u4EBA", rows: s.expenses.map(x => [fmt(x.spent_at), x.reason, x.asset_no, money(x.amount), x.operator]) }));
}
function Reports({ s, notify }) {
    const today = date(s.time), [start, setA] = state(new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)), [end, setB] = state(today), [period, setP] = state('day'), [data, setData] = state(null);
    effect(() => { let live = true; setData(null); if (start && end) {
        api('reports?start=' + start + '&end=' + end + '&period=' + period).then(d => { if (live)
            setData(d); }).catch(e => { if (live)
            notify(e.message); });
    } return () => { live = false; }; }, [start, end, period, s]);
    const total = k => data.items.reduce((n, x) => n + x[k], 0);
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "filters" },
            React.createElement("label", null,
                "\u5F00\u59CB\u65E5\u671F",
                React.createElement("input", { type: "date", value: start, onChange: e => setA(e.target.value) })),
            React.createElement("label", null,
                "\u7ED3\u675F\u65E5\u671F",
                React.createElement("input", { type: "date", value: end, onChange: e => setB(e.target.value) })),
            React.createElement(Filter, { title: "\u6C47\u603B\u65B9\u5F0F", value: period, set: setP, items: [['day', '按日'], ['week', '按周'], ['month', '按月']], all: "" }),
            React.createElement("button", { onClick: () => { setA(today); setB(today); setP('day'); } }, "\u4ECA\u65E5"),
            React.createElement("button", { onClick: () => { setA(today.slice(0, 7) + '-01'); setB(today); } }, "\u672C\u6708")),
        data && React.createElement(React.Fragment, null,
            React.createElement(Stats, { items: [['缴费收入', money(total('income'))], ['累计支出', money(total('expense'))], ['净收支', money(total('net'))], ['到店人次', total('visits')], ['指导人次', total('trained')]] }),
            React.createElement(Table, { cols: "\u65E5\u671F|\u6536\u5165|\u652F\u51FA|\u51C0\u6536\u652F|\u5230\u5E97\u4EBA\u6B21|\u6307\u5BFC\u4EBA\u6B21", rows: data.items.map(x => [x.label, money(x.income), money(x.expense), money(x.net), x.visits, x.trained]) }),
            React.createElement("h2", null, "\u6559\u7EC3\u6307\u5BFC\u60C5\u51B5"),
            React.createElement(Table, { cols: "\u6559\u7EC3|\u8D26\u53F7|\u6388\u8BFE\u8282\u6570|\u5B66\u5458\u4EBA\u6570|\u6307\u5BFC\u4EBA\u6B21", rows: data.coaches.map(x => [x.name, x.login, x.classes, x.members, x.trained]) })));
}
function AIHub({ s, go, notify }) {
    const [active, setActive] = state('chat'), [messages, setMessages] = state([{ role: 'assistant', content: '你好，我是你的 AI 健身助手。你可以咨询会员卡、课程预约、教练安排和打卡规则。涉及伤病或退款的问题，我会为你转接前台。' }]), [text, setText] = state(''), [sending, setSending] = state(false), [profile, setProfile] = state(s.ai_profile || null), [recommendations, setRecommendations] = state({ courses: [], coaches: [] }), [loading, setLoading] = state(true), [editing, setEditing] = state(false), [saving, setSaving] = state(false), [error, setError] = state('');
    const profileData = profile || s.ai_profile || {}, courses = recommendations.courses || [], coaches = recommendations.coaches || [];
    async function load() { setLoading(true); setError(''); try {
        const [p, r] = await Promise.all([api('ai/profile'), api('ai/recommendations?limit=5')]);
        setProfile(p);
        setRecommendations(r);
    }
    catch (e) {
        setError(e.message);
        notify(e.message);
    }
    finally {
        setLoading(false);
    } }
    effect(() => { load(); }, []);
    effect(() => { if (s.ai_profile)
        setProfile(s.ai_profile); }, [s.ai_profile]);
    async function send(e) { e.preventDefault(); const q = text.trim(); if (!q || sending)
        return; setMessages(x => [...x, { role: 'user', content: q }]); setText(''); setSending(true); try {
        const d = await api('ai/chat', { message: q });
        const answer = d.answer || d.reply || '暂时没有可用答复。';
        setMessages(x => [...x, { role: 'assistant', content: answer, meta: d.transferred ? '已转人工' : ('置信度 ' + Math.round((d.confidence || 0) * 100) + '%') }]);
    }
    catch (e) {
        setMessages(x => [...x, { role: 'assistant', content: '连接智能客服失败：' + e.message }]);
    }
    finally {
        setSending(false);
    } }
    async function save(e) { e.preventDefault(); if (saving)
        return; setSaving(true); setError(''); try {
        const d = Object.fromEntries(new FormData(e.currentTarget));
        const p = await api('ai/profile', d);
        setProfile(p);
        setEditing(false);
        const r = await api('ai/recommendations?limit=5');
        setRecommendations(r);
        notify('健身画像已更新，推荐结果已刷新');
    }
    catch (e) {
        setError(e.message);
        notify(e.message);
    }
    finally {
        setSaving(false);
    } }
    const quick = ['我想预约明天晚上的课程', '怎么取消课程预约？', '会员卡可以续费吗？'];
    function Profile() { return React.createElement("div", { className: "panel ai-profile" },
        React.createElement("div", { className: "row" },
            React.createElement("div", null,
                React.createElement("h3", null, "\u6211\u7684\u5065\u8EAB\u753B\u50CF"),
                React.createElement("span", { className: "sub" }, "\u6839\u636E\u76EE\u6807\u3001\u4F53\u6D4B\u548C\u8BAD\u7EC3\u884C\u4E3A\u751F\u6210")),
            React.createElement("button", { onClick: () => setEditing(!editing) }, editing ? '取消编辑' : '编辑画像')),
        !editing ? React.createElement(React.Fragment, null,
            React.createElement("div", { className: "ai-tags" }, (profileData.tags || []).map(x => React.createElement("span", { key: x }, x))),
            React.createElement("div", { className: "ai-facts" }, (profileData.evidence || []).map(x => React.createElement("div", { key: x }, x))),
            React.createElement("div", { className: "stats ai-mini-stats" },
                React.createElement("div", null,
                    React.createElement("span", { className: "sub" }, "\u8FD130\u5929\u6253\u5361"),
                    React.createElement("strong", null, profileData.checkins_30d ?? 0)),
                React.createElement("div", null,
                    React.createElement("span", { className: "sub" }, "\u5DF2\u5B8C\u6210\u8BAD\u7EC3"),
                    React.createElement("strong", null, profileData.completed_trainings ?? 0)),
                React.createElement("div", null,
                    React.createElement("span", { className: "sub" }, "\u5F85\u53C2\u52A0\u9884\u7EA6"),
                    React.createElement("strong", null, profileData.upcoming_bookings ?? 0))),
            React.createElement("p", { className: "sub" },
                "\u66F4\u65B0\u65F6\u95F4\uFF1A",
                fmt(profileData.updated_at),
                "\u3000\u4F24\u75C5/\u7981\u5FCC\uFF1A",
                profileData.injuries || '未填写')) : React.createElement("form", { className: "ai-form", onSubmit: save },
            React.createElement("div", { className: "ai-form-grid" },
                React.createElement("label", null,
                    "\u8BAD\u7EC3\u76EE\u6807",
                    React.createElement("select", { name: "goal", defaultValue: profileData.goal || '综合体能' },
                        React.createElement("option", null, "\u51CF\u8102"),
                        React.createElement("option", null, "\u589E\u808C"),
                        React.createElement("option", null, "\u5851\u5F62"),
                        React.createElement("option", null, "\u4F53\u80FD\u63D0\u5347"),
                        React.createElement("option", null, "\u5EB7\u590D\u8BAD\u7EC3"),
                        React.createElement("option", null, "\u7EFC\u5408\u4F53\u80FD"))),
                React.createElement("label", null,
                    "\u8BAD\u7EC3\u6C34\u5E73",
                    React.createElement("select", { name: "level", defaultValue: profileData.level || '入门' },
                        React.createElement("option", null, "\u5165\u95E8"),
                        React.createElement("option", null, "\u521D\u7EA7"),
                        React.createElement("option", null, "\u4E2D\u7EA7"),
                        React.createElement("option", null, "\u9AD8\u7EA7"))),
                React.createElement("label", null,
                    "\u8BAD\u7EC3\u65F6\u6BB5",
                    React.createElement("select", { name: "preferred_time", defaultValue: profileData.preferred_time || '不限' },
                        React.createElement("option", null, "\u4E0D\u9650"),
                        React.createElement("option", null, "\u65E9\u6668"),
                        React.createElement("option", null, "\u4E0A\u5348"),
                        React.createElement("option", null, "\u4E0B\u5348"),
                        React.createElement("option", null, "\u665A\u4E0A"))),
                React.createElement("label", null,
                    "\u5E74\u9F84",
                    React.createElement("input", { name: "age", type: "number", min: "12", max: "100", defaultValue: profileData.age ?? '' })),
                React.createElement("label", null,
                    "\u8EAB\u9AD8\uFF08cm\uFF09",
                    React.createElement("input", { name: "height_cm", type: "number", min: "80", max: "250", step: "0.1", defaultValue: profileData.height_cm ?? '' })),
                React.createElement("label", null,
                    "\u4F53\u91CD\uFF08kg\uFF09",
                    React.createElement("input", { name: "weight_kg", type: "number", min: "20", max: "300", step: "0.1", defaultValue: profileData.weight_kg ?? '' })),
                React.createElement("label", null,
                    "\u4F53\u8102\u7387\uFF08%\uFF09",
                    React.createElement("input", { name: "body_fat_pct", type: "number", min: "2", max: "70", step: "0.1", defaultValue: profileData.body_fat_pct ?? '' }))),
            React.createElement("label", null,
                "\u4F24\u75C5/\u8BAD\u7EC3\u7981\u5FCC",
                React.createElement("textarea", { name: "injuries", rows: "2", maxLength: "120", defaultValue: profileData.injuries || '', placeholder: "\u5982\u65E0\u8BF7\u7559\u7A7A" })),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { type: "submit", className: "primary", disabled: saving }, saving ? '保存中…' : '保存并刷新推荐')))); }
    function Recommendations() { return React.createElement("div", { className: "panel ai-recommend" },
        React.createElement("div", { className: "row" },
            React.createElement("div", null,
                React.createElement("h3", null, "\u4E2A\u6027\u5316\u63A8\u8350"),
                React.createElement("span", { className: "sub" }, "\u76EE\u6807\u5339\u914D + \u65F6\u6BB5\u5339\u914D + \u53EF\u9884\u7EA6\u5EA6 + \u5386\u53F2\u8FDE\u7EED\u6027")),
            React.createElement("button", { onClick: load, disabled: loading }, loading ? '加载中…' : '刷新推荐')),
        loading ? React.createElement("p", { className: "blank" }, "\u6B63\u5728\u5206\u6790\u4F60\u7684\u753B\u50CF\u2026") : error ? React.createElement("p", { className: "sub" }, "\u63A8\u8350\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002") : React.createElement(React.Fragment, null,
            React.createElement("h4", null, "\u63A8\u8350\u8BFE\u7A0B"),
            React.createElement("div", { className: "ai-recs" }, courses.length ? courses.map(x => React.createElement("div", { className: "ai-rec", key: x.id },
                React.createElement("div", { className: "row" },
                    React.createElement("strong", null, x.project),
                    React.createElement("span", { className: "ai-score" },
                        Math.round(x.score * 100),
                        "\u5206")),
                React.createElement("p", null,
                    x.kind === 1 ? '团课' : '私教',
                    " \u00B7 ",
                    x.coach,
                    "\u6559\u7EC3 \u00B7 ",
                    x.room),
                React.createElement("p", null,
                    fmt(x.start_at),
                    " \u2013 ",
                    time(x.end_at),
                    " \u00B7 \u4F59\u4F4D ",
                    x.remaining),
                React.createElement("small", null, x.reason),
                React.createElement("button", { onClick: () => go('课程预约'), className: "link" }, "\u53BB\u9884\u7EA6"))) : React.createElement("p", { className: "sub" }, "\u6682\u65E0\u7B26\u5408\u6761\u4EF6\u7684\u672A\u6765\u573A\u6B21\u3002")),
            React.createElement("h4", null, "\u63A8\u8350\u6559\u7EC3"),
            React.createElement("div", { className: "ai-recs" }, coaches.length ? coaches.map(x => React.createElement("div", { className: "ai-rec", key: x.coach_id },
                React.createElement("div", { className: "row" },
                    React.createElement("strong", null,
                        x.coach,
                        "\u6559\u7EC3"),
                    React.createElement("span", { className: "ai-score" },
                        Math.round(x.score * 100),
                        "\u5206")),
                React.createElement("p", null,
                    "\u8FD1\u671F\u53EF\u9884\u7EA6 ",
                    x.available_slots,
                    " \u4E2A\u65F6\u6BB5"),
                React.createElement("small", null, x.reason),
                React.createElement("button", { onClick: () => go('课程预约'), className: "link" }, "\u67E5\u770B\u8BFE\u8868"))) : React.createElement("p", { className: "sub" }, "\u6682\u65E0\u53EF\u63A8\u8350\u6559\u7EC3\u3002")))); }
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "ai-tabs" },
            React.createElement("button", { className: active === 'chat' ? 'selected' : '', onClick: () => setActive('chat') }, "\u667A\u80FD\u5BA2\u670D"),
            React.createElement("button", { className: active === 'profile' ? 'selected' : '', onClick: () => setActive('profile') }, "\u6211\u7684\u5065\u8EAB\u753B\u50CF"),
            React.createElement("button", { className: active === 'recommend' ? 'selected' : '', onClick: () => setActive('recommend') }, "\u8BFE\u7A0B\u4E0E\u6559\u7EC3\u63A8\u8350")),
        active === 'chat' && React.createElement("div", { className: "ai-layout" },
            React.createElement("section", { className: "panel ai-chat" },
                React.createElement("div", null,
                    React.createElement("h3", null, "AI \u5065\u8EAB\u5BA2\u670D"),
                    React.createElement("span", { className: "sub" }, "\u652F\u6301\u4F1A\u5458\u5361\u3001\u9884\u7EA6\u3001\u8BFE\u7A0B\u548C\u6559\u7EC3\u54A8\u8BE2")),
                React.createElement("div", { className: "ai-messages" }, messages.map((m, i) => React.createElement("div", { key: i, className: 'ai-message ' + m.role },
                    React.createElement("div", null, m.content),
                    m.meta && React.createElement("small", null, m.meta)))),
                React.createElement("div", { className: "ai-quick" }, quick.map(x => React.createElement("button", { key: x, onClick: () => setText(x) }, x))),
                React.createElement("form", { className: "ai-chat-form", onSubmit: send },
                    React.createElement("input", { value: text, onChange: e => setText(e.target.value), maxLength: "500", placeholder: "\u4F8B\u5982\uFF1A\u6211\u60F3\u9884\u7EA6\u4ECA\u665A\u7684\u745C\u4F3D\u8BFE" }),
                    React.createElement("button", { className: "primary", disabled: sending || !text.trim() }, sending ? '发送中…' : '发送')),
                React.createElement("small", { className: "sub" }, "\u6D89\u53CA\u4F24\u75C5\u3001\u9000\u6B3E\u6216\u5B89\u5168\u95EE\u9898\uFF0C\u8BF7\u4EE5\u6559\u7EC3/\u524D\u53F0\u786E\u8BA4\u7ED3\u679C\u4E3A\u51C6\u3002")),
            React.createElement(Profile, null)),
        active === 'profile' && React.createElement(Profile, null),
        active === 'recommend' && React.createElement(Recommendations, null));
}
const tabs = [[], ['AI健身助手', '课程预约', '我的预约', '会员卡', '打卡记录'], ['我的课表', '学员预约'], ['经营统计', '人员管理', '卡种管理', '项目管理', '场地管理', '器械管理', '课程排期', '预约记录', '打卡记录', '缴费与支出']];
function App() {
    const [s, set] = state(null), [ready, loaded] = state(false), [busy, lock] = state(false), [page, setPage] = state(''), [slot, setSlot] = state(''), [modal, show] = state(null), [message, notify] = state('');
    const go = (p, id = '') => { setPage(p); setSlot(id); };
    const serial = React.useRef(0);
    async function refresh() {
        const id = ++serial.current;
        try {
            const d = await api('state');
            if (id !== serial.current)
                return;
            set(d);
            if (!tabs[d.user.role].includes(page))
                go(tabs[d.user.role][0]);
        }
        catch (e) {
            if (id !== serial.current)
                return;
            if (e.status === 401) {
                set(null);
                show(null);
                go('');
            }
            else
                notify(e.message);
        }
        finally {
            loaded(true);
        }
    }
    effect(() => { refresh(); }, []);
    effect(() => { if (!message)
        return; let id = setTimeout(() => notify(''), 4000); return () => clearTimeout(id); }, [message]);
    async function run(action) {
        if (busy)
            return;
        serial.current++;
        lock(true);
        notify('');
        try {
            const result = await action();
            show(null);
            if (result?.message)
                notify(result.message);
            await refresh();
        }
        catch (e) {
            notify(e.message);
            if (e.status === 401 || e.status === 409) {
                show(null);
                await refresh();
            }
        }
        finally {
            lock(false);
        }
    }
    const post = (path, d) => run(() => api(path, d)), ask = (title, path, d, text, ok = '确定') => show({ title, text, ok, action: () => post(path, d) }), form = (title, path, fields, extra = {}, text = '') => show({ title, text, fields, action: d => post(path, { ...extra, ...d }) });
    const props = { s, form, post, ask, go, slot, page, notify };
    function schedule() { form('新增场次', 'manage/slots', [select('project_id', '健身项目', s.projects.filter(x => x.enabled).map(x => [x.id, x.name + (x.kind === 2 ? '（私教）' : '（团课）')])), select('coach_id', '教练', names(s.accounts.filter(a => a.role === 2))), select('room_id', '场地', s.rooms.filter(x => x.enabled).map(x => [x.id, x.name + '（' + x.capacity + '人）'])), field('start_at', '上课时间', 'datetime-local'), field('end_at', '下课时间', 'datetime-local'), field('capacity', '人数上限（私教填1）', 'number', 1, num)]); }
    function content() {
        if (configs[page])
            return React.createElement(Manage, { key: page, ...props });
        if (['课程预约', '我的课表', '课程排期'].includes(page))
            return React.createElement(Slots, { ...props, open: schedule });
        if (['我的预约', '预约记录', '学员预约'].includes(page))
            return React.createElement(Bookings, { ...props });
        if (page === '打卡记录')
            return React.createElement(Table, { cols: "\u4F1A\u5458|\u8425\u4E1A\u65E5|\u9996\u6B21\u6253\u5361\u65F6\u95F4", rows: s.checkins.map(x => [x.member || s.user.name, x.biz_date, fmt(x.check_time)]) });
        if (page === '会员卡')
            return React.createElement(Plans, { ...props });
        if (page === '缴费与支出')
            return React.createElement(Finance, { ...props });
        if (page === 'AI健身助手')
            return React.createElement(AIHub, { ...props });
        if (page === '经营统计')
            return React.createElement(Reports, { ...props });
    }
    return React.createElement(React.Fragment, null,
        ready && !s && React.createElement(Login, { run: run, busy: busy }),
        s && React.createElement(React.Fragment, null,
            React.createElement("header", null,
                React.createElement(Brand, null),
                React.createElement("div", { className: "actions" },
                    React.createElement("span", null,
                        s.user.name,
                        "\u3000",
                        s.user.login),
                    React.createElement("button", { onClick: () => form('修改密码', 'password', [field('old', '原密码', 'password'), field('password', '新密码（至少8位）', 'password')]) }, "\u4FEE\u6539\u5BC6\u7801"),
                    React.createElement("button", { disabled: busy, onClick: () => post('logout', {}) }, "\u9000\u51FA\u767B\u5F55"))),
            React.createElement("nav", null, tabs[s.user.role].map(t => React.createElement("button", { key: t, disabled: busy, className: page === t ? 'selected' : '', onClick: () => { go(t); if (page === t)
                    refresh(); } }, t))),
            React.createElement("main", null,
                React.createElement("div", { className: "top" },
                    React.createElement("h1", null, page),
                    React.createElement("div", { className: "actions" },
                        React.createElement("span", { className: "sub" },
                            "\u66F4\u65B0\u65F6\u95F4\u3000",
                            fmt(s.time)),
                        React.createElement("button", { disabled: busy, onClick: refresh }, "\u5237\u65B0"))),
                content()),
            React.createElement("footer", null,
                React.createElement("span", null, "\u5065\u8EAB\u4FF1\u4E50\u90E8\u7BA1\u7406\u7CFB\u7EDF\u3000\u8BFE\u7A0B\u5B9E\u9A8C"),
                React.createElement("span", null, "\u5317\u4EAC\u65F6\u95F4\u3000\uFF5C\u3000\u7F34\u8D39\u4E3A\u6A21\u62DF\u64CD\u4F5C"))),
        modal && React.createElement(Dialog, { modal: modal, busy: busy, close: () => show(null) }),
        message && React.createElement("div", { role: "status", className: "notice", onClick: () => notify('') }, message));
}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App, null));
