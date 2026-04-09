# 🕐 Overtime Approval System
### 基于 Google Workspace 的员工加班自动化审批系统

[![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-4285F4?style=flat&logo=google&logoColor=white)](https://script.google.com)
[![Google Forms](https://img.shields.io/badge/Google%20Forms-7248B9?style=flat&logo=google&logoColor=white)](https://forms.google.com)
[![Google Sheets](https://img.shields.io/badge/Google%20Sheets-34A853?style=flat&logo=google-sheets&logoColor=white)](https://sheets.google.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

一个完全免费、零成本、基于 Google Workspace 工具链实现的**自动化加班审批流程**。无需购买任何第三方软件，利用 Google Forms、Google Sheets 和 Google Apps Script 即可完成从**员工提交申请 → 主管邮件审批 → 结果自动通知**的全流程闭环。

---

## ✨ 功能亮点

- 📝 **在线申请**：员工通过 Google Form 填写加班申请，表单自动验证邮箱格式
- 📧 **一键审批**：主管收到精美 HTML 邮件，点击「批准」或「拒绝」按钮即可完成审批，无需登录任何系统
- 🔗 **预填表单**：审批链接自动预填申请 ID 和审批结果，主管只需选择补偿方式并提交
- 🧮 **智能计算**：自动调用国内节假日 API 判断是否为工作日/调休日，并据此计算实际有效加班时长
- 📬 **差异化通知**：
  - **批准**：自动抄送 HR 领导，并允许主管额外抄送其他人，同时通知申请人
  - **拒绝**：仅通知申请人，不打扰 HR 领导
- 🗄️ **数据自动归档**：所有申请信息、审批状态实时写入 Google Sheets，便于追溯与统计分析
- 🔐 **防重复处理**：状态锁机制确保同一申请不会被重复审批

---

## 🏗️ 系统架构

```
Employee                    Manager                      HR / Applicant
   │                           │                               │
   │  Fill Google Form #1      │                               │
   ├──────────────────────►    │                               │
   │                           │  ◄── Approval Email ──────────┤
   │                           │     (Approve / Reject button) │
   │                           │                               │
   │                           │  Submit Google Form #2        │
   │                           ├──────────────────────►        │
   │                           │                               │
   │              Apps Script processes submission             │
   │                           │                               │
   │              ┌────────────┴──────────────┐               │
   │              │ Approved                  │ Rejected       │
   │              ▼                           ▼               │
   │   Notify Applicant ✅          Notify Applicant ❌        │
   │   CC: HR Leader                (HR not disturbed)        │
   │   CC: Optional others                                     │
   └──────────────────────────────────────────────────────────►│
                  Google Sheets auto-archive all data
```

---

## 📁 项目结构

```
overtime-approval-system/
│
├── src/
│   └── Code.gs              # Google Apps Script 核心代码
│
├── docs/
│   ├── demo.html            # 交互式流程演示页面（可在浏览器直接打开）
│   └── screenshots/         # 系统截图
│       ├── 员工加班申请表.png
│       ├── 加班批准表格.png
│       ├── 加班通知邮件截图.png
│       ├── 领导审批跳转图.png
│       ├── 领导审批后台记录.png
│       ├── 后台自动记录数据-1.png
│       └── 流程演示-英文版.png
│
├── 加班申请流程.md           # 系统设计文档（原始需求说明）
├── README.md
└── LICENSE
```

---

## 🚀 部署指南

### 前置条件

- 拥有 Google 账号（Gmail 账号即可）
- 所有操作在 Google Drive 完成，无需安装任何软件

### Step 1 — 创建 Google Form #1（员工申请表）

在 Google Drive 创建一份 Google Form，включая以下字段：

| # | 字段名称 | 类型 | 说明 |
|---|---------|------|------|
| 1 | 申请人姓名 | 简短回答 | 必填 |
| 2 | 部门 | 下拉菜单 | 必填 |
| 3 | 加班日期 | 日期 | 必填 |
| 4 | 加班开始时间 | 时间 | 必填 |
| 5 | 加班结束时间 | 时间 | 必填 |
| 6 | 加班原因 | 段落 | 必填 |
| 7 | 加班方式 | 单选（调休/加班费/其他） | 必填 |
| 8 | 直属主管邮箱 | 简短回答（需开启邮箱格式验证） | 必填 |
| - | 申请人邮箱 | 由 Form 自动收集（需开启收集电子邮件地址） | 自动 |

### Step 2 — 创建 Google Form #2（主管审批表）

创建第二份 Google Form，字段如下：

| # | 字段名称 | 类型 | 说明 |
|---|---------|------|------|
| 1 | 申请 ID | 简短回答 | 由系统自动预填，主管无需填写 |
| 2 | 审批人姓名 | 简短回答 | 可选 |
| 3 | 审批结果 | 单选（Approved / Rejected） | 必填，由链接预填 |
| 4 | 补偿方式 | 单选（调休 / 加班费 / 其他） | 批准时必填 |
| 5 | 额外抄送邮箱 | 简短回答 | 可选，多个邮箱用逗号隔开 |

> ⚙️ **重要**：Form #2 需开启**收集电子邮件地址**，脚本通过此字段识别审批人。

### Step 3 — 配置 Google Apps Script

1. 打开 Form #1 对应的 **Google Sheets 回复表格**
2. 点击菜单栏 **扩展程序 → Apps Script**
3. 将 `src/Code.gs` 的全部内容粘贴进编辑器，**替换**原有代码
4. 修改顶部「用户配置区」中的以下变量：

```javascript
// ‼️ 必须修改的配置项
const HR_LEADER_EMAIL = 'hr-leader@yourcompany.com';  // HR 领导邮箱
const SHEET_NAME = 'Form Responses 1';                 // Form #1 的回复工作表名称（默认不变）
const APPROVAL_SHEET_NAME = 'Form Responses 2';       // Form #2 的回复工作表名称（默认不变）

const APPROVAL_FORM_ID = 'YOUR_FORM_2_ID';            // Form #2 的表单 ID（从 URL 中获取）
const ENTRY_ID_APP_ID = 'entry.XXXXXXXXXX';           // Form #2 "申请ID" 字段的 Entry ID
const ENTRY_ID_RESULT = 'entry.XXXXXXXXXX';           // Form #2 "审批结果" 字段的 Entry ID
const ENTRY_ID_COMPENSATION = 'entry.XXXXXXXXXX';     // Form #2 "补偿方式" 字段的 Entry ID
const ENTRY_ID_CC = 'entry.XXXXXXXXXX';               // Form #2 "额外抄送" 字段的 Entry ID
```

> 📌 **如何获取 Entry ID？** 打开 Form #2 的预览链接，右键检查元素，找到各字段的 `name` 属性，其值即为 Entry ID（格式如 `entry.1234567890`）。

### Step 4 — 设置触发器

在 Apps Script 编辑器中，点击左侧 **⏰ 触发器** 图标，添加两个触发器：

| 函数名 | 事件来源 | 事件类型 |
|--------|---------|---------|
| `onFormSubmit` | 来自试算表 | 提交表单时 |
| `processApprovalSubmission` | 来自试算表 | 提交表单时 |

> ⚠️ **注意**：两个触发器均绑定在同一张 Sheets 上。脚本内部会自动通过工作表名称区分是哪个 Form 触发的，无需担心冲突。

### Step 5 — 测试

1. 打开 Form #1，以员工身份提交一条测试申请
2. 检查主管邮箱是否收到带有「批准/拒绝」按钮的审批邮件
3. 点击「批准」，确认 Form #2 已自动预填申请 ID 和审批结果
4. 提交 Form #2，检查申请人邮箱是否收到审批结果通知，并检查 Google Sheets 中的状态是否更新

---

## 📸 系统截图

### 员工申请表单
![员工加班申请表](docs/screenshots/员工加班申请表.png)

### 主管审批邮件
![加班通知邮件截图](docs/screenshots/加班通知邮件截图.png)

### 主管审批跳转表单
![领导审批跳转图](docs/screenshots/领导审批跳转图.png)

### 后台数据自动归档
![后台自动记录数据](docs/screenshots/后台自动记录数据-1.png)

### 审批记录
![领导审批后台记录](docs/screenshots/领导审批后台记录.png)

---

## 🔧 核心代码说明

| 函数 | 说明 |
|------|------|
| `onFormSubmit(e)` | 触发器 1：当员工提交申请时运行。生成申请 ID，计算加班时长，向主管发送审批邮件 |
| `processApprovalSubmission(e)` | 触发器 2：当主管提交审批表单时运行。更新审批状态，调用通知函数 |
| `sendFinalNotification(row, sheet)` | 向申请人发送最终结果邮件，若批准则同时抄送 HR 及其他指定人员 |
| `getDayType(dateObject)` | 调用 [timor.tech](https://timor.tech/api/holiday) 节假日 API，判断加班日期类型，精确计算有效加班时长 |
| `formatNameFromEmail(email)` | 辅助函数，从邮箱地址自动解析并格式化姓名 |

---

## 🔑 关键设计决策

**Q: 为什么用 Form #2 而不是自定义 Web App 来做审批？**  
A: Google Forms 无需任何权限申请即可在邮件客户端中通过链接打开，兼容性最佳。通过 URL 预填参数的方式，让主管体验接近"一键审批"，极大降低使用门槛。

**Q: 如何防止主管重复审批？**  
A: `processApprovalSubmission` 函数在处理前会检查 Sheets 中该申请的状态字段，若不为 `Pending approval` 则直接返回，不执行任何操作。

**Q: 节假日 API 不可用时怎么办？**  
A: `getDayType` 函数包含完整的 fallback 逻辑——API 请求失败时自动退回到「判断是否为周末」的兜底方案，保证系统不中断。

---

## 📄 License

[MIT License](LICENSE) © 2026
