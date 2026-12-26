const node = (tag, attrs = {}, ...children) => {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  element.append(...children.flat().filter(value => value != null));
  return element;
};
const el = (tag, className, ...children) => node(tag, className ? {class: className} : {}, ...children);
const text = (tag, value, className) => el(tag, className, value || '');
const link = (label, href, className) => node('a', {href, ...(className && {class: className})}, label);
const nonempty = items => items.filter(Boolean);
const main = document.querySelector('#main');
const params = new URLSearchParams(location.search);
const pages = {
  projects: ['projects.html', '项目作品'],
  blog: ['blog.html', '开发博客'],
  experience: ['experience.html', '经历与荣誉'],
  contact: ['contact.html', '联系方式'],
};
const pagePath = key => './' + pages[key][0];
const activePage = Object.keys(pages).find(key => location.pathname.endsWith('/' + pages[key][0]));
const contentLink = (type, slug) => pagePath(type === 'project' ? 'projects' : 'blog') + '?' + new URLSearchParams({[type]: slug});
const section = (id, title, ...children) => node('section', {id, class: 'section'}, el('div', 'section-head', text('h2', title)), ...children);
const tags = items => el('div', 'tags', items.map(item => text('span', item, 'tag')));
function safeUrl(value, local = false) {
  if (!value) return '';
  if (local && /^media\/[a-zA-Z0-9._-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}
const external = (label, value) => {
  const href = safeUrl(value);
  return href ? link(label, href, 'button') : null;
};
function media(items) {
  return items.flatMap(item => {
    const src = safeUrl(item.src, true);
    if (!src) return [];
    const caption = item.caption ? text('figcaption', item.caption) : null;
    return [el('figure', '', item.type === 'video'
      ? node('video', {src, controls: '', preload: 'metadata', playsinline: '', 'aria-label': item.caption || '项目视频'})
      : node('img', {src, alt: item.caption || '', loading: 'lazy'}), caption)];
  });
}
function hero(profile) {
  const portrait = safeUrl(profile.avatar, true);
  return el('section', 'hero', el('div', '', text('p', profile.location, 'kicker'),
    text('h1', profile.name), text('h2', profile.role), text('p', profile.bio, 'lead'),
    el('div', 'actions', link('浏览项目 ↗', pagePath('projects'), 'button primary'), link('联系我', pagePath('contact'), 'button'))),
  el('div', 'plate', text('span', 'DEVELOPER PORTFOLIO', 'meta'),
    portrait ? node('img', {src: portrait, alt: profile.name}) : text('span', profile.initials || profile.name, 'monogram'),
    text('span', profile.focus, 'meta')));
}
function projectCard(project) {
  const cover = safeUrl(project.cover, true);
  return node('a', {class: 'card', href: contentLink('project', project.slug)},
    el('div', 'cover', cover ? node('img', {src: cover, alt: '', loading: 'lazy'}) : project.mark || '↗'),
    el('div', 'card-body', text('p', [project.role, project.period].filter(Boolean).join(' · '), 'meta'),
      text('h3', project.title), text('p', project.summary, 'lead'), tags(project.stack),
      text('span', '查看项目文档 ↗', 'meta')));
}
function home(data) {
  const {profile, projects, posts, experience, awards} = data;
  const contacts = nonempty([
    profile.email && link(profile.email, 'mailto:' + encodeURIComponent(profile.email).replace('%40', '@')),
    profile.phone && link(profile.phone, 'tel:' + encodeURIComponent(profile.phone)),
    safeUrl(profile.github) && link('GitHub ↗', safeUrl(profile.github)),
  ]);
  const sections = () => [
    section('projects', '项目作品', projects.length ? el('div', 'grid', projects.map(projectCard)) : text('p', '暂无项目。', 'lead')),
    section('blog', '开发博客', posts.length ? posts.slice().sort((a,b) => b.date.localeCompare(a.date)).map(post =>
      node('a', {class: 'entry', href: contentLink('post', post.slug)}, text('span', post.date, 'meta'),
        text('h3', post.title), text('p', post.summary, 'lead'))) : text('p', '暂无文章。', 'lead')),
    section('experience', '经历与技能', el('div', 'columns',
      el('div', '', experience.map(item => el('article', 'panel', text('p', item.period, 'meta'),
        text('h3', item.title), text('p', item.subtitle), text('p', item.details, 'lead prose')))),
      el('div', 'panel', text('h3', '专业技能'), tags(profile.skills)))),
    section('awards', '荣誉与证书', el('div', 'columns', awards.map(item =>
      el('article', 'panel', text('h3', item.title), text('p', item.details, 'lead'))))),
    section('contact', '联系方式', el('div', 'contact', text('h3', profile.name), text('p', profile.role),
      el('div', 'actions', contacts.length ? contacts : '暂无公开联系方式。'))),
  ];
  if (!activePage) {
    main.replaceChildren(hero(profile));
    return;
  }
  const title = pages[activePage][1];
  document.title = title + ' · ' + profile.name;
  const content = sections().filter(item => item.id === activePage || (activePage === 'experience' && item.id === 'awards'));
  const header = el('header', 'detail', text('h1', title));
  if (activePage !== 'experience') content[0].querySelector('.section-head').remove();
  main.replaceChildren(header, ...content);
}
function detail(item, isProject) {
  if (!item) {
    main.replaceChildren(el('div', 'detail', link('← 返回主页', './'), text('h1', '页面未找到')));
    return;
  }
  document.title = item.title + ' · ' + document.querySelector('#brand-name').textContent;
  const sections = isProject ? [
    ['overview', '项目介绍', item.overview], ['usage', '使用方式', item.usage],
    ['docs', '配套文档', item.docs], ['cases', '使用案例', item.cases],
  ] : [['article', '正文', item.body]];
  if (item.media.length) sections.push(['media', '图片与视频', '']);
  const cover = isProject && safeUrl(item.cover, true);
  main.replaceChildren(el('header', 'detail',
    link(isProject ? '← 所有项目' : '← 开发博客', pagePath(isProject ? 'projects' : 'blog')),
    text('h1', item.title), text('p', [item.role, item.period || item.date].filter(Boolean).join(' · '), 'meta'),
    text('p', item.summary, 'lead'), isProject ? tags(item.stack) : null,
    item.repo || item.demo ? el('div', 'actions', external('源码 ↗', item.repo), external('在线演示 ↗', item.demo)) : null,
    cover ? el('figure', '', node('img', {src: cover, alt: item.title + '项目封面'})) : null),
    el('div', 'doc-layout', node('aside', {class: 'doc-nav', 'aria-label': '页面目录'},
      sections.map(([id, title]) => link(title, '#' + id))), el('div', '', sections.map(([id, title, body]) =>
      section(id, title, id === 'media' ? media(item.media) : text('div', body || '内容待补充。', 'prose'))))));
}
try {
  const response = await fetch('content.json');
  if (!response.ok) throw new Error('无法读取网站内容');
  const data = await response.json();
  document.querySelector('#brand-name').textContent = data.profile.name;
  document.title = data.profile.name + ' · 开发作品集';
  const current = params.has('project') ? 'projects' : params.has('post') ? 'blog' : activePage;
  if (current) document.querySelector('nav a[href="' + pagePath(current) + '"]')?.setAttribute('aria-current', 'page');
  document.querySelector('#footer').replaceChildren(text('span', '© ' + new Date().getFullYear() + ' ' + data.profile.name), link('返回顶部 ↑', '#'));
  if (params.has('project')) detail(data.projects.find(item => item.slug === params.get('project')), true);
  else if (params.has('post')) detail(data.posts.find(item => item.slug === params.get('post')), false);
  else {
    const oldSection = location.hash.slice(1);
    const destination = oldSection === 'awards' ? 'experience' : oldSection;
    if (!activePage && Object.hasOwn(pages, destination)) {
      location.replace(pagePath(destination) + (oldSection === 'awards' ? '#awards' : ''));
    } else home(data);
  }
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch {
  main.replaceChildren(el('div', 'detail', text('h1', '内容加载失败'), text('p', '请刷新页面重试。')));
}

