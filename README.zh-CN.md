# Knowledge Base

[English](README.md) · [Français](README.fr.md) · [Español](README.es.md)

Knowledge Base 是面向 ChatGPT 学习场景的个人知识库，把学习对话整理成可连续阅读的教材式笔记、例题和交互式解答。像教材一样连续阅读，像老师一样分层解释，像笔记本一样自由积累。

课程支持连续阅读和完整目录；知识点可融入精选例题，解答支持数学推导、独立的其他解法和原地展开的追问。ChatGPT 通过 MCP 整理、编辑和删除资料，并可撤销最近一轮。支持 Markdown、LaTeX、代码、附件和私人学习记录。

例如说「把刚才聊的整理进去」「把这个追问加到之前那道题里」「这个解法也记下来」「撤销刚才的修改」。

项目针对 ChatGPT、Codex 和 ChatGPT Sites 设计，以个人使用为主；平台功能取决于账户及权限，不承诺支持其他 AI 客户端或托管环境。DeepSeek 审核是可选功能。

## 最近更新

SVG 插图现在会适应阅读宽度：合适的插图与相邻正文对齐，窄屏保留上下排列。视口修复还解决了数学模型重新进入视野时可能空白的问题。

搜索支持索引检索和收录查重。笔记和题解支持经过校验的 SVG 插图与按需加载的交互数学模型。可视化功能已在独立开发环境测试；每个托管部署仍需单独验证 MCP 读写和其他用户的访问拒绝。

升级已有数据库前请备份数据，并先在副本上验证 0018–0019 迁移。详见[部署和升级说明](docs/deployment.md)。

## 开始使用

需要 Node.js 22.13 或更新版本及 npm。依次运行 `npm run install:ci`、`npm run db:migrate`、`npm run dev -- --hostname 127.0.0.1`，打开终端显示的本机地址。本地开发身份需要 `npm run db:seed`，该命令也写入示例课程，切勿在部署数据库运行。本地开发认证仅用于本机回环地址。创建私有 Site 前请阅读[部署和 MCP](docs/deployment.md)。

项目使用 React、TypeScript、Vinext、Drizzle、D1 和 R2，迁移位于 `drizzle/`。随附 Sites Vite 插件保留其[许可证](scripts/vite/sites-vite-plugin.LICENSE)。

项目采用 [MIT 许可证](LICENSE)。第三方组件仍适用各自许可证，见[第三方声明](THIRD_PARTY_NOTICES.md)。

此前的独立源码快照已在本地验证安装、构建、空 D1 迁移、启动和 MCP 基本操作。独立私有 Site 已部署且所有者登录成功；托管 MCP 读写与其他用户访问拒绝尚未验证。详见[部署说明](docs/deployment.md)。

[Project progress](PROGRESS.md)
