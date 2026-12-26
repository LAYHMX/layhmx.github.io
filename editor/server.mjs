import http from 'node:http';
import {createReadStream} from 'node:fs';
import {mkdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const port = Number(process.env.RESUME_PORT || 4173);
const authority = '127.0.0.1:' + port;
const origin = 'http://' + authority;
const contentFile = path.join(root, 'docs', 'content.json');
const editorFiles = new Map([['/editor/', 'index.html'], ['/editor/editor.js', 'editor.js']]);
const mediaTypes = new Map([
  ['jpg','image/jpeg'], ['jpeg','image/jpeg'], ['png','image/png'], ['webp','image/webp'],
  ['gif','image/gif'], ['avif','image/avif'], ['mp4','video/mp4'], ['webm','video/webm'],
]);
const staticTypes = new Map([['html','text/html; charset=utf-8'], ['css','text/css; charset=utf-8'],
  ['js','text/javascript; charset=utf-8'], ['json','application/json; charset=utf-8'], ...mediaTypes]);
let busy = false;

const git = async (...args) => (await run('git', args, {cwd: root, windowsHide:true, timeout:120000})).stdout.trim();
const fail = (message, status = 400) => Object.assign(new Error(message), {status});
function json(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req, max) {
  if (Number(req.headers['content-length']) > max) throw fail('文件超过大小上限。', 413);
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > max) throw fail('文件超过大小上限。', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const record = (value, strings) => value && typeof value === 'object' &&
  strings.split(' ').every(key => typeof value[key] === 'string');
const list = (value, check) => Array.isArray(value) && value.every(check);
const media = value => list(value, item => record(item, 'type src caption') && ['image','video'].includes(item.type));
const slug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
function validate(data) {
  const strings = value => list(value, item => typeof item === 'string');
  if (!data || !record(data.profile, 'name initials role location bio focus email phone github avatar') ||
      !data.profile.name.trim() || !strings(data.profile.skills) ||
      !list(data.projects, item => record(item, 'slug title mark role period summary overview usage docs cases cover repo demo') &&
        slug(item.slug) && item.title.trim() && strings(item.stack) && media(item.media)) ||
      !list(data.posts, item => record(item, 'slug title date summary body') && slug(item.slug) && item.title.trim() && media(item.media)) ||
      !list(data.experience, item => record(item, 'title subtitle period details')) ||
      !list(data.awards, item => record(item, 'title details'))) throw fail('请检查姓名、项目或博客标题，以及由小写字母、数字和连字符组成的网址标识。');
  for (const items of [data.projects, data.posts]) {
    if (new Set(items.map(item => item.slug)).size !== items.length) throw fail('同类内容的网址标识不能重复。');
  }
}
async function save(req) {
  const body = await readBody(req, 2 * 1024 * 1024);
  let data;
  try { data = JSON.parse(body); } catch { throw fail('内容格式错误。'); }
  validate(data);
  const temp = contentFile + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(data, null, 2) + '\n');
    await rename(temp, contentFile);
  } finally {
    await rm(temp, {force:true});
  }
  return data;
}
async function upload(req, url) {
  const ext = url.searchParams.get('ext')?.toLowerCase();
  const type = mediaTypes.get(ext);
  if (!type || req.headers['content-type'] !== type) throw fail('请选择支持的图片或视频格式。');
  const buffer = await readBody(req, (type.startsWith('video/') ? 45 : 10) * 1024 * 1024);
  if (!buffer.length) throw fail('文件为空。');
  const folder = path.join(root, 'docs', 'media');
  await mkdir(folder, {recursive:true});
  const filename = randomUUID() + '.' + ext;
  await writeFile(path.join(folder, filename), buffer, {flag:'wx'});
  return {src:'media/' + filename, type:type.split('/')[0]};
}
async function publish(req) {
  let remote;
  try { remote = await git('remote', 'get-url', 'origin'); } catch { throw fail('请先连接 GitHub 仓库，再一键推送。'); }
  if (!/^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+)\/\1\.github\.io(?:\.git)?$/i.test(remote)) {
    throw fail('origin 必须指向账号对应的 GitHub Pages 用户仓库。');
  }
  const branch = await git('branch', '--show-current');
  if (!branch) throw fail('请先切换到 Pages 发布分支。');
  const data = await save(req);
  const sources = [
    data.profile.avatar,
    ...data.projects.flatMap(item => [item.cover, ...item.media.map(entry => entry.src)]),
    ...data.posts.flatMap(item => item.media.map(entry => entry.src)),
  ];
  const paths = ['docs/content.json'];
  for (const source of new Set(sources)) {
    if (!source.startsWith('media/')) continue;
    if (!/^media\/[a-f0-9-]+\.[a-z0-9]+$/.test(source) ||
        !(await stat(path.join(root, 'docs', source)).catch(() => null))?.isFile()) {
      throw fail('媒体文件不存在：' + source);
    }
    paths.push('docs/' + source);
  }
  await git('add', '--', ...paths);
  if (await git('status', '--porcelain', '--', ...paths)) {
    await git('commit', '--only', '-m', 'Update portfolio content', '--', ...paths);
  }
  const result = await git('push', '--set-upstream', 'origin', branch);
  return {message:'已推送至 GitHub。Pages 发布完成后会更新。', result};
}
async function serve(req, res) {
  if (req.headers.host !== authority) throw fail('请使用本机编辑地址。', 403);
  const url = new URL(req.url, origin);
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-resume-editor'] !== '1') {
      throw fail('请通过本机编辑器操作。', 403);
    }
    if (busy) throw fail('上一项操作仍在进行。', 409);
    busy = true;
    try {
      if (url.pathname === '/api/save') {
        await save(req);
        return json(res, 200, {message:'已保存到本地。'});
      }
      if (url.pathname === '/api/upload') return json(res, 201, await upload(req, url));
      if (url.pathname === '/api/publish') return json(res, 200, await publish(req));
      throw fail('接口不存在。', 404);
    } finally { busy = false; }
  }
  if (!['GET','HEAD'].includes(req.method)) throw fail('请求方式不支持。', 405);
  const editor = editorFiles.get(url.pathname);
  let filename;
  if (editor) filename = path.join(root,'editor',editor);
  else if (url.pathname === '/') filename = path.join(root,'docs','index.html');
  else if (/^\/(?:(?:index|projects|blog|experience|contact)\.html|site\.js|style\.css|content\.json|media\/[a-f0-9-]+\.[a-z0-9]+)$/.test(url.pathname)) {
    filename = path.join(root,'docs',url.pathname.slice(1));
  } else throw fail('页面不存在。', 404);
  const mime = staticTypes.get(path.extname(filename).slice(1));
  if (!mime) throw fail('文件格式不支持。', 404);
  const {size} = await stat(filename);
  const range = req.headers.range && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  let bounds;
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (start > end) {
      res.writeHead(416, {'Content-Range':'bytes */' + size}).end();
      return;
    }
    bounds = {start,end};
  }
  res.writeHead(bounds ? 206 : 200, {'Content-Type':mime, 'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff', 'Accept-Ranges':'bytes',
    'Content-Length':bounds ? bounds.end - bounds.start + 1 : size,
    ...(bounds && {'Content-Range':`bytes ${bounds.start}-${bounds.end}/${size}`})});
  if (req.method === 'HEAD') return res.end();
  createReadStream(filename,bounds).on('error', () => res.destroy()).pipe(res);
}
http.createServer((req,res) => {
  serve(req,res).catch(error => {
    if (res.headersSent) return res.destroy();
    const status = error.status || (error.code === 'ENOENT' ? 404 : 500);
    const message = error.stderr?.trim() || (status === 404 ? '文件或页面不存在。' : error.message);
    json(res,status,{message});
  });
}).listen(port,'127.0.0.1',() => console.log('Portfolio: ' + origin + '/\nEditor:    ' + origin + '/editor/'));

