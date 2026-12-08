# 生宸溪 · Sia Sheng

打开 `dist/index.html` 即可本地预览。部署到静态主机时，以 `dist` 为站点根目录。

## 更新简历

在 `dist/content.js` 修改内容。每条双语文案使用 `{ zh: "中文", en: "English" }`。

- 在 `projects` 添加项目记录。字段与 `work` 一致，可填写 `title`、`role`、`dates` 和 `bullets`。
- 在 `portfolio.github` 或 `portfolio.websites` 添加 `{ title: { zh: "名称", en: "Title" }, url: "https://…" }`。
- 文件放入 `dist/assets`，在 `portfolio.files` 中填写标题和相对地址，例如 `assets/portfolio.pdf`。
- 追加或修改后刷新本地页面。托管版本需要重新发布。
