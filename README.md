# FAFU做题区之王

一个纯静态、可离线使用的大学课程刷题网站。当前收录 **1410 题**：

| 科目 | 题量 |
| --- | ---: |
| 生物化学 | 692 |
| 习概 | 325 |
| 毛概 | 362 |
| 大学物理C | 31 |
| 编程类 | 外部入口 |

支持按章节刷题、单选 / 多选 / 判断 / 填空 / 简答计算题、错题本、学习统计、限时模拟考试、PDF 试卷与成绩单、浅色 / 深色主题、手机端适配，以及本地进度导出 / 导入。

> **开源版说明**：仓库默认**不连接任何云端服务**，评论只保存在当前浏览器（本机模式）。项目内不包含 API Key、访问令牌、私有环境 ID 或任何个人联系方式。需要共享评论或外部编程题库链接时，按下方「可选配置」填写你自己的配置即可。

## 快速开始

解压后，在项目根目录任选一种方式：

1. 直接双击 `index.html`（浏览器打开，刷题功能完整可用）。
2. Windows：双击 `start.bat`，访问 <http://127.0.0.1:8765/>。
3. 任意系统：`python -m http.server 8765`，再打开 <http://127.0.0.1:8765/>。

本地预览和 `file://` 打开时，共享评论会自动退回「仅本机」，不影响刷题、错题本、统计和考试。

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库（公开或私有均可，Pages 可用性取决于账号计划）。
2. 把本压缩包**解压**，打开里面的 `fafu-quiz` 文件夹。
3. 把该文件夹**内部**的文件和目录上传到仓库根目录，确保仓库根目录能直接看到 `index.html`。
   - 可以直接用网页上传，也可以用 Git 推送：
     ```bash
     git init
     git add .
     git commit -m "Initial commit"
     git branch -M main
     git remote add origin https://github.com/<你的用户名>/<仓库名>.git
     git push -u origin main
     ```
4. 打开仓库 **Settings → Pages**，Source 选择 **Deploy from a branch**，Branch 选择 `main`、目录选择 `/ (root)`，保存。
5. 等待一两分钟，访问 `https://<你的用户名>.github.io/<仓库名>/`。

> 直接上传 `.zip` 文件到 GitHub 不会自动解压，务必先解压再上传项目文件。

## 可选配置

### 1. 开启「加科目」共享评论

默认是安全的本机模式。如果你想让大家都能看到评论，需要自己的腾讯云 CloudBase 环境：

1. 按 [`CLOUDBASE_SETUP.md`](CLOUDBASE_SETUP.md) 创建环境、开启匿名登录、创建集合 `fafu_comments` 并配置权限。
2. 打开 `app.js`，把顶部的 `CLOUD_ENV` 从空字符串改为你的环境 ID：
   ```js
   var CLOUD_ENV = '你的 CloudBase 环境 ID';
   ```
3. 重新部署。页面 CSP 已允许 `https://*.api.tcloudbasegateway.com`，不需要再改 `index.html`。

注意：静态网站没有服务端身份校验。「只能删除自己的评论」是页面层限制，不能阻止恶意用户直接调用数据库接口。**请使用专门的环境并留意评论内容**，不要把 API Key 等密钥放进仓库。环境 ID 本身不是密钥，但公开后可能被滥用，所以开源默认配置留空。

### 2. 修改「编程类」外链

`build_data.py` 里的编程类入口默认指向占位地址 `https://example.com/`。改成自己的题库地址后重新生成数据：

```bash
python build_data.py
```

随后刷新页面即可。

## 题库结构

- `bank/` 是题库源文件（UTF-8 JSON），按科目分目录。
- `build_data.py` 会检查空题干、重复题干、选项不足、答案越界等问题，并生成 `data.js`。
- 题库详细来源说明、每种题型的 JSON 写法、毛概/习概/大学物理的章节表见 `bank/` 与生成脚本内的注释。
- 题库内容整理自课程资料与学习分享，仅供学习交流；如涉及版权问题请在仓库 Issue 中联系处理。

## 项目结构

```text
fafu-quiz/
├─ index.html            页面骨架与 CSP
├─ style.css             全部样式（浅色/深色主题、手机端、打印排版）
├─ app.js                刷题、判分、统计、考试、PDF、主题、评论等交互逻辑
├─ data.js               由 build_data.py 生成的题库数据
├─ assets/logo.png       站点图标
├─ bank/                 题库源文件（JSON）
├─ build_data.py         题库构建脚本
├─ start.bat             Windows 本地预览脚本
├─ CLOUDBASE_SETUP.md    可选：共享评论配置步骤
├─ SECURITY.md           安全模型与漏洞报告方式
├─ LICENSE               开源许可证（代码部分 MIT）
└─ .gitignore
```

## 安全说明

- 纯静态前端，没有后端、数据库密钥、支付或账号系统。
- 评论内容在渲染前会做 HTML 转义；页面包含内容安全策略（CSP），默认禁止内联脚本和 `eval`。
- 外部链接使用 `rel="noopener noreferrer"`。
- 共享评论默认关闭；开启后的匿名数据库权限风险见 [`SECURITY.md`](SECURITY.md)。

## 许可证

代码部分采用 [MIT License](LICENSE)。题库内容来自公开课程资料与学习分享，仅供学习交流，相关权利归原作者或原出处所有。

本网站免费，禁止出售。
