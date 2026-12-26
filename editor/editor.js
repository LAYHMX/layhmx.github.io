const fields = document.querySelector('#fields');
const selector = document.querySelector('#section');
const status = document.querySelector('#status');
const buttons = [...document.querySelectorAll('#toolbar button')];
const schema = {
  profile: [['name','姓名'],['initials','封面文字'],['role','岗位方向'],['location','地点与身份'],
    ['bio','个人介绍','text'],['focus','技术方向'],['email','公开邮箱'],['phone','公开手机'],
    ['github','GitHub 主页网址'],['avatar','头像图片','image'],['skills','技能（逗号分隔）','list']],
  projects: [['title','项目名称'],['slug','网址标识（小写字母、数字和连字符）'],['mark','封面文字'],
    ['role','角色'],['period','项目时间'],['summary','项目摘要','text'],['stack','技术栈（逗号分隔）','list'],
    ['overview','项目介绍','text'],['usage','使用方式','text'],['docs','配套文档','text'],['cases','使用案例','text'],
    ['repo','源码网址'],['demo','演示网址'],['cover','封面图片','image'],['media','图片与视频','media']],
  posts: [['title','文章标题'],['slug','网址标识（小写字母、数字和连字符）'],['date','发布日期（YYYY-MM-DD）'],
    ['summary','摘要','text'],['body','正文','text'],['media','图片与视频','media']],
  experience: [['title','学校或机构'],['subtitle','专业或职位'],['period','时间'],['details','经历详情','text']],
  awards: [['title','奖项或证书'],['details','描述','text']],
};
const extensions = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',
  webp:'image/webp',avif:'image/avif',mp4:'video/mp4',webm:'video/webm'};
let data;
let dirty = false;
let busy = false;

function make(tag, label) {
  const element = document.createElement(tag);
  if (label) element.textContent = label;
  return element;
}
function setStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('danger', error);
}
function action(label, callback, danger = false) {
  const button = make('button',label);
  button.type = 'button';
  button.className = danger ? 'button danger' : 'button';
  button.addEventListener('click', callback);
  return button;
}
function field(label, value, onInput, multiline = false) {
  const wrapper = make('label',label);
  const input = make(multiline ? 'textarea' : 'input');
  input.value = value;
  input.addEventListener('input', () => {
    dirty = true;
    onInput(input.value);
  });
  wrapper.append(input);
  return wrapper;
}
async function api(endpoint, body, type) {
  const response = await fetch('/api/' + endpoint, {method:'POST',headers:{
    'Content-Type':type,'X-Resume-Editor':'1',
  },body});
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
}
async function perform(callback) {
  if (busy) return;
  busy = true;
  buttons.forEach(button => button.disabled = true);
  selector.disabled = true;
  fields.inert = true;
  try { await callback(); }
  catch (error) { setStatus(error.message, true); }
  finally {
    busy = false;
    buttons.forEach(button => button.disabled = false);
    selector.disabled = false;
    fields.inert = false;
  }
}
function fileInput(imageOnly, onUpload) {
  const wrapper = make('label', imageOnly ? '上传图片（最多 10 MB）' : '上传图片或视频（10 MB / 45 MB）');
  const input = make('input');
  input.type = 'file';
  input.accept = Object.entries(extensions).filter(([,type]) => !imageOnly || type.startsWith('image/'))
    .map(([ext]) => '.' + ext).join(',');
  input.addEventListener('change', () => perform(async () => {
    const file = input.files[0];
    if (!file) return;
    const ext = file.name.split('.').at(-1).toLowerCase();
    const type = extensions[ext];
    if (!type || (imageOnly && !type.startsWith('image/'))) throw new Error('请选择支持的媒体格式。');
    if (file.size > (type.startsWith('video/') ? 45 : 10) * 1024 * 1024) throw new Error('文件超过大小上限。');
    setStatus('正在导入文件…');
    const media = await api('upload?ext=' + ext,file,type);
    onUpload(media,file.name);
    dirty = true;
    render();
    setStatus('文件已导入。保存后可在预览中查看。');
  }));
  wrapper.append(input);
  return wrapper;
}
function mediaFields(entry) {
  const group = make('fieldset');
  group.append(make('legend','图片与视频'));
  entry.media.forEach((item,index) => {
    const row = make('fieldset');
    const format = make('select');
    for (const [value,label] of [['image','图片'],['video','视频']]) {
      const option = make('option',label);
      option.value = value;
      format.append(option);
    }
    format.value = item.type;
    format.addEventListener('change', () => { item.type = format.value; dirty = true; });
    const label = make('label','媒体类型');
    label.append(format);
    row.append(label,field('媒体网址或文件路径',item.src,value => item.src = value),
      field('说明与替代文字',item.caption,value => item.caption = value),
      action('移除媒体',() => { entry.media.splice(index,1); dirty = true; render(); },true));
    group.append(row);
  });
  group.append(fileInput(false,(item,name) => entry.media.push({...item,caption:name})),
    action('添加媒体网址',() => { entry.media.push({type:'image',src:'',caption:''}); dirty = true; render(); }));
  return group;
}
function entryFields(entry, descriptors) {
  const group = make('div');
  group.className = 'panel';
  for (const [key,label,kind] of descriptors) {
    if (kind === 'media') {
      group.append(mediaFields(entry));
      continue;
    }
    const value = kind === 'list' ? entry[key].join(', ') : entry[key];
    group.append(field(label,value,next => {
      entry[key] = kind === 'list' ? next.split(/[,，]/).map(item => item.trim()).filter(Boolean) : next;
    },kind === 'text'));
    if (kind === 'image') group.append(fileInput(true,item => entry[key] = item.src));
  }
  return group;
}
function render() {
  const key = selector.value;
  const descriptors = schema[key];
  if (key === 'profile') {
    fields.replaceChildren(entryFields(data.profile,descriptors));
    return;
  }
  const entries = data[key];
  fields.replaceChildren(action('新增条目',() => {
    const item = Object.fromEntries(descriptors.map(([fieldName,,kind]) =>
      [fieldName, kind === 'media' || kind === 'list' ? [] : '']));
    if ('slug' in item) item.slug = (key === 'projects' ? 'project-' : 'post-') + Date.now();
    if ('date' in item) item.date = new Date().toISOString().slice(0,10);
    entries.unshift(item);
    dirty = true;
    render();
    fields.querySelector('input')?.focus();
  }), ...entries.map((entry,index) => {
    const wrapper = make('fieldset');
    wrapper.append(make('legend',entry.title || '新条目'),entryFields(entry,descriptors),
      action('删除条目',() => {
        if (!confirm('删除条目「' + (entry.title || '新条目') + '」？')) return;
        entries.splice(index,1);
        dirty = true;
        render();
      },true));
    return wrapper;
  }));
}
async function persist(endpoint) {
  return perform(async () => {
    setStatus(endpoint === 'publish' ? '正在提交并推送…' : '正在保存…');
    const result = await api(endpoint,JSON.stringify(data),'application/json');
    dirty = false;
    setStatus(result.message);
  });
}
fields.addEventListener('submit', event => event.preventDefault());
selector.addEventListener('change', () => { if (data) render(); });
document.querySelector('#save').addEventListener('click', () => persist('save'));
document.querySelector('#publish').addEventListener('click', () => persist('publish'));
window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
try {
  const response = await fetch('/content.json');
  if (!response.ok) throw new Error('无法读取简历内容。');
  data = await response.json();
  render();
  buttons.forEach(button => button.disabled = false);
  setStatus('内容已加载。');
} catch (error) { setStatus(error.message,true); }

