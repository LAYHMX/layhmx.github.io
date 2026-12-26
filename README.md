# 艾禹衡 · 动态简历

公开网站位于 `docs/`，包含个人资料、项目专题、开发博客、教育经历、证书和联系方式。本地编辑器使用 Node.js 18+ 与 Git，无需安装项目依赖。

## 本地使用

```powershell
npm start
```

- [公开站预览](http://127.0.0.1:4173/)
- [本地内容编辑器](http://127.0.0.1:4173/editor/)

在编辑器中切换栏目，新增或修改项目、文章、经历和证书。项目和文章通过“网址标识”生成链接，保留已有标识可以让已分享的地址继续有效。保存后刷新预览。

可上传 JPG、PNG、GIF、WebP、AVIF 图片（单个最多 10 MB），或者 MP4、WebM 视频（单个最多 45 MB）。也支持填写能直接打开媒体文件的 HTTP(S) 网址。可通过 Git 删除确实不再引用的本地媒体文件。

## 首次连接 GitHub Pages

1. 在 GitHub 账户下建立公开空仓库，命名为 `账号名.github.io`。
2. 将本地仓库连接到该地址并首次推送。命令里的 `USERNAME` 换成账号名。

   ```powershell
   git remote add origin https://github.com/USERNAME/USERNAME.github.io.git
   git push -u origin main
   ```

3. 到仓库的 **Settings → Pages**，选择 **Deploy from a branch**，发布分支选 `main`，目录选 `/docs`。
4. 等 GitHub Pages 发布完成，访问 `https://USERNAME.github.io/`。

参考 [GitHub Pages 官方快速入门](https://docs.github.com/en/pages/quickstart)。

## 日常推送

点击编辑器中的 **一键推送**，编辑器保存当前表单、提交内容和媒体文件、用本机 Git 凭据推送当前分支。其他已暂存文件不会并入编辑器创建的内容提交。终端的 Git 凭据管理器可用于首次登录；遇到推送失败时按页面显示的 Git 信息处理后重试。GitHub Pages 仅发布 `docs/`。

