/**
 * ===================================================================================
 * Google Workspace 加班申请自动化审批系统 - Apps Script 代码 (v34 - 时区修复)
 *
 * @author muuchrl
 * @version 34.0
 *
 * ===================================================================================
 */

// ============================== 用户配置区 (请在此处修改) ==============================
// ‼️ 重要：请将下面的邮箱地址替换为您HR领导的真实、有效邮箱！
const HR_LEADER_EMAIL = 'someone@mail.com';
const SHEET_NAME = 'Form Responses 1'; // 员工提交申请的工作表名
const APPROVAL_SHEET_NAME = 'Form Responses 2'; // 主管审批表单的回复工作表名

// --- ↓↓↓ 请将下面5个值替换为您获取到的真实ID ↓↓↓ ---
const APPROVAL_FORM_ID = '12345678901234567890';
const ENTRY_ID_APP_ID = 'entry.1234567890';       // “申请ID”问题的Entry ID
const ENTRY_ID_RESULT = 'entry.1234567890';       // “审批结果”问题的Entry ID
const ENTRY_ID_COMPENSATION = 'entry.1234567890'; // “补偿方式”问题的新Entry ID
const ENTRY_ID_CC = 'entry.1234567890';           // “额外抄送”问题的新Entry ID
// --- ↑↑↑ 请确保以上5个值已正确修改 ↑↑↑ ---

// ============================== 程序代码区 (通常无需修改) ==============================

/**
 * [v29] 通过国内API查询指定日期的类型
 */
function getDayType(dateObject) {
    // --- [v34 时区修复] 使用 "Asia/Shanghai" 替代 "GMT" 来格式化日期 ---
    const formattedDate = Utilities.formatDate(dateObject, "Asia/Shanghai", "yyyy-MM-dd");
    const apiUrl = `https://timor.tech/api/holiday/info/${formattedDate}`;

    try {
        const response = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true });
        if (response.getResponseCode() === 200) {
            const data = JSON.parse(response.getContentText());
            Logger.log(`${formattedDate} 的日期类型是: ${data.type.name} (代码: ${data.type.type})`);
            return data.type.type;
        } else {
            Logger.log(`查询国内节假日API失败。将使用备用方案(判断周末)。`);
            const dayOfWeek = dateObject.getDay();
            return (dayOfWeek === 0 || dayOfWeek === 6) ? 1 : 0;
        }
    } catch (e) {
        Logger.log(`调用国内节假日API时发生错误: ${e.toString()}。将使用备用方案。`);
        const dayOfWeek = dateObject.getDay();
        return (dayOfWeek === 0 || dayOfWeek === 6) ? 1 : 0;
    }
}

/**
 * 辅助函数，用于从邮箱地址解析姓名。
 */
function formatNameFromEmail(email) {
    if (!email || email.indexOf('@') === -1) { return 'Unknown'; }
    let namePart = email.split('@')[0].replace(/[._]/g, ' ');
    return namePart.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}


/**
 * 触发器 1: 当员工提交加班申请时运行
 */
function onFormSubmit(e) {
    try {
        // [v33] 触发器来源检查
        if (e.range.getSheet().getName() !== SHEET_NAME) {
            Logger.log(`onFormSubmit被'${e.range.getSheet().getName()}'表的提交触发，已自动忽略。`);
            return;
        }

        // [v31] 安全检查，保护前两行不被写入
        if (e.range.getRow() <= 2) {
            Logger.log(`脚本在表头区域 (第 ${e.range.getRow()} 行) 被触发，已自动停止以保护表头。`);
            return;
        }

        Logger.log('[DEBUG] e.values array: ' + JSON.stringify(e.values));

        const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
        if (!sheet) {
            Logger.log(`错误：找不到名为 "${SHEET_NAME}" 的工作表。`);
            return;
        }

        const row = e.range.getRow();
        const values = e.values;

        // [v32] 防覆盖检查：只在H列为空时才计算并写入时长
        const hoursCell = sheet.getRange(row, 8);
        if (hoursCell.getValue() === "" || hoursCell.getValue() === null) {
            const overtimeDateStr = values[4];
            const startTimeStr = values[5];
            const endTimeStr = values[6];
            let totalOvertimeHours = 0;

            if (overtimeDateStr && startTimeStr && endTimeStr) {
                const startTime = new Date(`${overtimeDateStr} ${startTimeStr}`);
                let endTime = new Date(`${overtimeDateStr} ${endTimeStr}`);
                if (endTime < startTime) { endTime.setDate(endTime.getDate() + 1); }
                totalOvertimeHours = Math.round(((endTime - startTime) / 3600000) * 10) / 10;
            }
            hoursCell.setValue(totalOvertimeHours);

            let effectiveOvertimeHours = 0;
            const overtimeDate = new Date(overtimeDateStr);
            const dayType = getDayType(overtimeDate);

            if (dayType === 1 || dayType === 2) {
                effectiveOvertimeHours = totalOvertimeHours;
            } else {
                const startTime = new Date(`${overtimeDateStr} ${startTimeStr}`);
                let endTime = new Date(`${overtimeDateStr} ${endTimeStr}`);
                if (endTime < startTime) { endTime.setDate(endTime.getDate() + 1); }

                const cutoffTime = new Date(overtimeDate);
                cutoffTime.setHours(19, 0, 0, 0);

                if (startTime >= cutoffTime) {
                    effectiveOvertimeHours = totalOvertimeHours;
                } else if (endTime > cutoffTime) {
                    const effectiveMillis = endTime - cutoffTime;
                    effectiveOvertimeHours = Math.round((effectiveMillis / 3600000) * 10) / 10;
                }
            }
            sheet.getRange(row, 19).setValue(effectiveOvertimeHours);
        } else {
            Logger.log(`第 ${row} 行的H列已有数据，跳过写入加班时长以防覆盖。`);
        }

        const applicantEmail = values[1];
        const applicantName = formatNameFromEmail(applicantEmail);
        sheet.getRange(row, 3).setValue(applicantName);

        const managerEmail = values[8];
        Logger.log('[DEBUG] Attempting to send email to: "' + managerEmail + '"');

        const timestamp = new Date();
        const appId = `OT-${Utilities.formatDate(timestamp, "Asia/Shanghai", "yyyyMMdd")}-${row}`;
        sheet.getRange(row, 14).setValue(appId);
        sheet.getRange(row, 13).setValue('Pending approval');

        const formBaseUrl = `https://docs.google.com/forms/d/e/${APPROVAL_FORM_ID}/viewform?usp=pp_url`;
        const approveUrl = `${formBaseUrl}&${ENTRY_ID_APP_ID}=${encodeURIComponent(appId)}&${ENTRY_ID_RESULT}=Approved`;
        const rejectUrl = `${formBaseUrl}&${ENTRY_ID_APP_ID}=${encodeURIComponent(appId)}&${ENTRY_ID_RESULT}=Rejected`;

        const subject = `[Overtime Approval ${appId}] From ${applicantName} application requires your processing.`;

        const htmlBody = `
    <!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Overtime Approval</title><style>@import url('https://fonts.googleapis.com/css2?family=Jost:wght@400;700;900&display=swap');</style></head><body style="margin: 0; padding: 0; font-family: 'Jost', sans-serif; background-color: #F0F4F8;"><div style="width: 100%; max-width: 600px; margin: 20px auto; padding: 40px; box-sizing: border-box; background-color: #E0F1F5; position: relative; overflow: hidden; border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);"><h1 style="font-size: 5rem; font-weight: 900; color: #11A7BC; line-height: 1; margin: 0; letter-spacing: -3px; text-transform: uppercase; text-shadow: 4px 4px #c0d1d5;"><span style="display: block; font-size: 2.5rem; font-weight: 700; margin-bottom: -15px; letter-spacing: 0; opacity: 0.8;">OVERTIME</span> APPROVAL</h1><p style="font-size: 1.25rem; font-weight: 400; color: #555; margin-top: 20px;">A new overtime application from <strong>${applicantName}</strong>. The details are as follows:</p><div style="background-color: #FFFFFF; padding: 30px; margin-top: 30px; border-radius: 8px; position: relative; z-index: 2; box-shadow: 0 5px 15px rgba(0, 0, 0, 0.05);"><table cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="padding-bottom: 20px; width: 120px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 700; color: #11A7BC; margin: 0; text-transform: uppercase; letter-spacing: 1px;">REQ.</p></td><td style="padding-bottom: 20px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 400; color: #333; margin: 0;">${applicantName} (<a href="mailto:${applicantEmail}" style="color: #11A7BC; text-decoration: none; font-weight: 700;">${applicantEmail}</a>)</p></td></tr><tr><td style="padding-bottom: 20px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 700; color: #11A7BC; margin: 0; text-transform: uppercase; letter-spacing: 1px;">Dept.</p></td><td style="padding-bottom: 20px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 400; color: #333; margin: 0;">${values[3]}</p></td></tr><tr><td style="padding-bottom: 20px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 700; color: #11A7BC; margin: 0; text-transform: uppercase; letter-spacing: 1px;">Date</p></td><td style="padding-bottom: 20px; vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 400; color: #333; margin: 0;">${values[4]}</p></td></tr><tr><td style="vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 700; color: #11A7BC; margin: 0; text-transform: uppercase; letter-spacing: 1px;">Time</p></td><td style="vertical-align: top;"><p style="font-size: 1.2rem; font-weight: 400; color: #333; margin: 0;">${values[5]} - ${values[6]}</p></td></tr></table></div><p style="font-size: 1rem; font-weight: 400; color: #555; margin-top: 40px; text-align: center; line-height: 1.5;">请点击下方按钮进行审批。链接将打开一个已填好的表单，您只需选择补偿方式并点击提交即可。<br>Please click the button below to approve. The link will open a pre-filled form. You just need to select the compensation method and click Submit.</p><div style="text-align: center; margin-top: 30px;"><a href="${approveUrl}" style="text-decoration: none; background-color: #17D7A0; color: #FFF; padding: 15px 30px; border-radius: 50px; font-weight: 700; font-size: 1.1rem; letter-spacing: 1px; display: inline-block; margin: 0 10px;">批准 (Approve)</a><a href="${rejectUrl}" style="text-decoration: none; background-color: #11A7BC; color: #FFF; padding: 15px 30px; border-radius: 50px; font-weight: 700; font-size: 1.1rem; letter-spacing: 1px; display: inline-block; margin: 0 10px;">拒绝 (Reject)</a></div></div></body></html>
    `;

        MailApp.sendEmail({ to: managerEmail, subject: subject, htmlBody: htmlBody });
    } catch (err) {
        Logger.log(`Error in onFormSubmit: ${err.toString()}`);
    }
}

/**
 * 触发器 2: 当主管提交“审批操作表单”时运行
 */
function processApprovalSubmission(e) {
    try {
        // [v33] 触发器来源检查
        if (e.range.getSheet().getName() !== APPROVAL_SHEET_NAME) {
            Logger.log(`processApprovalSubmission被'${e.range.getSheet().getName()}'表的提交触发，已自动忽略。`);
            return;
        }

        const approvalData = e.values;
        const appId = approvalData[2];
        const resultInEnglish = approvalData[3];
        const compensation = approvalData[4];
        const optionalCC = approvalData[5] || '';

        let resultInChinese = '';
        if (resultInEnglish === 'Approved') { resultInChinese = 'Approved'; }
        else if (resultInEnglish === 'Rejected') { resultInChinese = 'Rejected'; }

        const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
        const data = sheet.getDataRange().getValues();

        let rowToUpdate = -1;
        for (let i = 1; i < data.length; i++) {
            if (data[i][13] == appId) {
                rowToUpdate = i + 1;
                break;
            }
        }

        if (rowToUpdate === -1) {
            Logger.log(`在主表中未找到申请ID ${appId}`);
            return;
        }

        const currentStatus = sheet.getRange(rowToUpdate, 13).getValue();
        if (currentStatus !== 'Pending approval') {
            Logger.log(`申请 ${appId} 已被处理`);
            return;
        }

        const approverEmail = e.namedValues['Email Address'][0];
        sheet.getRange(rowToUpdate, 13).setValue(resultInChinese);
        sheet.getRange(rowToUpdate, 15).setValue(approverEmail);
        sheet.getRange(rowToUpdate, 16).setValue(new Date());
        sheet.getRange(rowToUpdate, 17).setValue(compensation);
        sheet.getRange(rowToUpdate, 18).setValue(optionalCC);

        sendFinalNotification(rowToUpdate, sheet);
        Logger.log(`成功处理了申请 ${appId}，新状态为 ${resultInChinese}。`);

    } catch (err) {
        Logger.log(`Error in processApprovalSubmission: ${err.toString()}`);
    }
}

/**
 * 发送最终结果通知邮件
 */
function sendFinalNotification(row, sheet) {
    const rowData = sheet.getRange(row, 1, 1, 19).getValues()[0];

    const applicantEmail = rowData[1];
    const applicantName = rowData[2];
    const overtimeDate = Utilities.formatDate(new Date(rowData[4]), "Asia/Shanghai", "yyyy-MM-dd");
    const overtimeDuration = rowData[7];
    const status = rowData[12];
    const approver = rowData[14];
    const compensation = rowData[16];
    const optionalCC = rowData[17];

    let subject = '';
    let htmlBody = '';
    let options = {};

    let statusHtml = '';
    if (status === 'Approved') {
        subject = `[Approved] Overtime Application of ${applicantName} (Date: ${overtimeDate})`;
        statusHtml = `<span style="font-size: 18px; font-weight: bold; color: #28a745;">✓ Approved</span>`;

        let ccList = [];
        if (HR_LEADER_EMAIL && HR_LEADER_EMAIL.includes('@')) { ccList.push(HR_LEADER_EMAIL); }
        if (optionalCC) {
            const additionalEmails = optionalCC.split(',').map(email => email.trim());
            ccList = ccList.concat(additionalEmails);
        }
        const uniqueCcList = [...new Set(ccList)];
        if (uniqueCcList.length > 0) { options.cc = uniqueCcList.join(','); }

    } else {
        subject = `[Rejected] Overtime Application of ${applicantName} (Date: ${overtimeDate})`;
        statusHtml = `<span style="font-size: 18px; font-weight: bold; color: #dc3545;">✗ Rejected</span>`;
    }

    const companyLogoUrl = 'https://www.company.com/wp-content/uploads/2021/11/black.svg';

    htmlBody = `
    <!DOCTYPE html><html><head><style>.body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; } .container { max-width: 600px; margin: 20px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05); } .header { background-color: #f8f9fa; padding: 20px; text-align: center; border-bottom: 1px solid #dee2e6; } .header img { max-width: 150px; } .content { padding: 30px; color: #333333; line-height: 1.6; } .content h2 { color: #000000; margin-top: 0; } .info-table { width: 100%; margin-top: 20px; border-collapse: collapse; } .info-table td { padding: 12px 0; border-bottom: 1px solid #eeeeee; } .info-table td:first-child { color: #6c757d; width: 120px; } .footer { background-color: #f8f9fa; padding: 20px; text-align: center; font-size: 12px; color: #6c757d; }</style></head><body class="body"><div class="container"><div class="header"><img src="${companyLogoUrl}" alt="Company Logo"></div><div class="content"><h2>Overtime Application Processing Notice</h2><p>Hello, the overtime application submitted by ${applicantName} has been processed. The final results are as follows：</p><table class="info-table"><tr><td>Satus</td><td>${statusHtml}</td></tr><tr><td>Applicant</td><td>${applicantName} (${applicantEmail})</td></tr><tr><td>Date</td><td>${overtimeDate}</td></tr><tr><td>Duration</td><td>${overtimeDuration} hours </td></tr>${status === 'Approved' && compensation ? `<tr><td>Compensation</td><td><b>${compensation}</b></td></tr>` : ''}<tr><td>Approver</td><td>${approver}</td></tr></table></div><div class="footer">This is an automated message. Please do not reply.<br>This notice has been sent to the applicant${status === 'Approved' ? '，and cc to relevant leader' : ''}。</div></div></body></html>
  `;

    options.to = applicantEmail;
    options.subject = subject;
    options.htmlBody = htmlBody;

    try {
        MailApp.sendEmail(options);
        Logger.log(`成功发送最终审批通知至 ${applicantEmail}`);
    } catch (err) {
        Logger.log(`发送最终通知邮件失败: ${err.toString()}`);
    }
}

