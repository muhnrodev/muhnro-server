export type EmailContent = {
  subject: string;
  text: string;
  html: string;
};

type Detail = [label: string, value: string];

type EmailTemplate = {
  subject: string;
  title: string;
  intro: string;
  details: Detail[];
  button?: { label: string; url: string };
  note: string;
};

const WEBSITE_URL = 'https://www.muhnro.com';
const ACCOUNTS_URL = 'https://accounts.muhnro.com';
const SUPPORT_EMAIL = 'support@muhnro.com';
const IMAGES_URL = `${WEBSITE_URL}/email`;
const FONT = "Archivo, 'Helvetica Neue', Arial, sans-serif";

const footerLinks = [
  { label: 'Privacy', url: `${WEBSITE_URL}/privacy-policy` },
  { label: 'Muhnro Account', url: ACCOUNTS_URL },
  { label: 'Terms of Use', url: `${WEBSITE_URL}/terms-of-use` },
];

const socialLinks = [
  { label: 'Muhnro', icon: 'icon-grey.png', url: WEBSITE_URL },
];

const legalText = [
  'You are receiving this message because this email has been registered to an account with Muhnro.com.',
  'This email and any attachments are intended only for the recipient. They may contain confidential, proprietary, or privileged information. If you are not the intended recipient, any review, distribution, copying, or reliance on this email is strictly prohibited. If you have received this email in error, please notify the sender immediately and delete the original message and any copies. Unauthorized use or disclosure of the contents may result in legal action.',
  'All rights to the Muhnro logo and associated trademarks are the exclusive property of the Muhnro Corporation.',
  'Any questions about Muhnro Corporation policies and guidelines should be directed to publications@group.muhnro.com.',
];

const ADDRESS =
  'PO Box 636, Saint George Parish, Commonwealth of Dominica, 00109-8000';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const copyright = () =>
  `Copyright © ${new Date().getFullYear()} Muhnro Corporation. All rights reserved.`;

const renderDetail = ([label, value]: Detail) => `
              <tr>
                <td class="label" width="165" valign="top" style="padding:0 0 12px;font-weight:700">${escapeHtml(label)}</td>
                <td valign="top" style="padding:0 0 12px;word-break:break-word">${escapeHtml(value)}</td>
              </tr>`;

const renderButton = (button: { label: string; url: string }) => `
            <p style="margin:12px 0 24px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:9px 20px;border-radius:99px;background:#825cff;color:#ffffff;font-size:18px;line-height:24px;text-decoration:none">${escapeHtml(button.label)}</a></p>`;

const renderHtml = (template: EmailTemplate) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(template.subject)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@300;400;700&display=swap" rel="stylesheet">
    <style>
      @media (max-width: 599px) {
        .pad { padding-left: 24px !important; padding-right: 24px !important; }
        .title { font-size: 22px !important; }
        .label { width: 110px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#ffffff">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #000000;font-family:${FONT};color:#4e4e4e">
            <tr>
              <td class="pad" bgcolor="#000000" style="padding:20px 60px;background:#000000">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td width="40"><img src="${IMAGES_URL}/icon-white.png" width="28" height="28" alt="Muhnro" style="display:block;border:0;color:#ffffff;font-size:12px"></td>
                    <td class="title" align="right" style="font-size:28px;line-height:32px;font-weight:300;color:#ffffff">${escapeHtml(template.title)}</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="pad" style="padding:36px 60px;font-size:16px;line-height:25px">
                <p style="margin:0 0 24px">${escapeHtml(template.intro)}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:25px">${template.details.map(renderDetail).join('')}
                </table>${template.button ? renderButton(template.button) : ''}
                <p style="margin:12px 0 24px">${escapeHtml(template.note)}</p>
                <p style="margin:0 0 24px">If you need any further help, email <a href="mailto:${SUPPORT_EMAIL}" style="color:#4e4e4e">${SUPPORT_EMAIL}</a>.</p>
                <p style="margin:0">Regards,<br>Muhnro Team<br><a href="${WEBSITE_URL}" style="color:#825cff">www.muhnro.com</a></p>
              </td>
            </tr>
            <tr>
              <td class="pad" bgcolor="#f5f5f5" style="padding:36px 60px;background:#f5f5f5;font-size:12px;line-height:17px">
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 36px">
                  <tr>
                    <td valign="top"><img src="${IMAGES_URL}/logo-black.png" width="128" height="29" alt="Muhnro" style="display:block;border:0;color:#000000;font-size:24px;font-weight:700"></td>
                    <td class="title" style="padding:4px 0 0 10px;font-size:28px;line-height:32px;font-weight:300;color:#000000">&middot;&nbsp;It&rsquo;s your move</td>
                  </tr>
                </table>
                ${legalText.map((text) => `<p style="margin:0 0 20px">${escapeHtml(text)}</p>`).join('\n                ')}
                <p style="margin:0 0 16px">${socialLinks.map((link) => `<a href="${link.url}" style="display:inline-block;margin-right:16px"><img src="${IMAGES_URL}/${link.icon}" width="24" height="24" alt="${link.label}" style="display:block;border:0"></a>`).join('')}</p>
                <p style="margin:0 0 4px;color:#825cff">${footerLinks.map((link) => `<a href="${link.url}" style="color:#825cff;text-decoration:none">${link.label}</a>`).join(' | ')}</p>
                <p style="margin:0">${copyright()}<br>${ADDRESS}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

const renderText = (template: EmailTemplate) =>
  [
    template.intro,
    template.details.map(([label, value]) => `${label}: ${value}`).join('\n'),
    ...(template.button
      ? [`${template.button.label}: ${template.button.url}`]
      : []),
    template.note,
    `If you need any further help, email ${SUPPORT_EMAIL}.`,
    `Regards,\nMuhnro Team\n${WEBSITE_URL}`,
    '--',
    ...legalText,
    `${copyright()}\n${ADDRESS}`,
  ].join('\n\n');

const buildEmail = (template: EmailTemplate): EmailContent => ({
  subject: template.subject,
  text: renderText(template),
  html: renderHtml(template),
});

export const verificationCodeEmail = (data: {
  email: string;
  code: string;
  minutes: number;
}) =>
  buildEmail({
    subject: `${data.code} is your Muhnro code`,
    title: 'E-mail Confirmation',
    intro: 'Enter this code to confirm your e-mail address.',
    details: [
      ['Code', data.code],
      ['E-mail', data.email],
      ['Expires in', `${data.minutes} minutes`],
    ],
    note: "If you didn't ask for this code, you can ignore this e-mail.",
  });

export const passwordResetEmail = (data: {
  email: string;
  link: string;
  minutes: number;
}) =>
  buildEmail({
    subject: 'Reset your Muhnro password',
    title: 'Password Reset',
    intro: 'We received a request to reset the password for your account.',
    details: [
      ['Account', data.email],
      ['Expires in', `${data.minutes} minutes`],
    ],
    button: { label: 'Reset Password', url: data.link },
    note: "This link works once. If you didn't ask for it, you can ignore this e-mail and your password won't change.",
  });

export const emailChangedEmail = (data: {
  oldEmail: string;
  newEmail: string;
}) =>
  buildEmail({
    subject: 'Your Muhnro e-mail was changed',
    title: 'E-mail Changed',
    intro: 'The e-mail for your Muhnro account was changed.',
    details: [
      ['Old e-mail', data.oldEmail],
      ['New e-mail', data.newEmail],
    ],
    note: "If you made this change, you don't need to do anything. If you didn't, contact us straight away.",
  });

export const passwordChangedEmail = (data: { email: string }) =>
  buildEmail({
    subject: 'Your Muhnro password was changed',
    title: 'Password Changed',
    intro: 'The password for your Muhnro account was changed.',
    details: [['Account', data.email]],
    note: "If you made this change, you don't need to do anything. If you didn't, reset your password and contact us straight away.",
  });

export const twoFactorChangedEmail = (data: {
  email: string;
  change: string;
}) =>
  buildEmail({
    subject: 'Your two-factor authentication was changed',
    title: 'Two-Factor Changed',
    intro: 'The two-factor authentication on your Muhnro account was changed.',
    details: [
      ['Account', data.email],
      ['Change', data.change],
    ],
    note: "If you made this change, you don't need to do anything. If you didn't, change your password and contact us straight away.",
  });

export const accountDeletionEmail = (data: { email: string; date: Date }) =>
  buildEmail({
    subject: 'Your Muhnro account will be deleted',
    title: 'Account Deletion',
    intro: 'We received a request to delete your Muhnro account.',
    details: [
      ['Account', data.email],
      ['Deleted on', formatDate(data.date)],
    ],
    note: 'Changed your mind, or was this not you? Sign in before that date to keep your account.',
  });

export const passkeyAddedEmail = (data: { email: string; device: string }) =>
  buildEmail({
    subject: 'A passkey was added to your Muhnro account',
    title: 'Passkey Added',
    intro: 'A new passkey can now be used to sign in to your Muhnro account.',
    details: [
      ['Account', data.email],
      ['Added on', data.device],
    ],
    note: "If this was you, you don't need to do anything. If it wasn't, remove the passkey, change your password and contact us straight away.",
  });

export const dataReadyEmail = (data: {
  email: string;
  availableUntil: Date;
  link: string;
}) =>
  buildEmail({
    subject: 'Your Muhnro data is ready',
    title: 'Data Request',
    intro: 'The copy of your data that you asked for is ready to download.',
    details: [
      ['Account', data.email],
      ['Available until', formatDate(data.availableUntil)],
    ],
    button: {
      label: 'Download',
      url: data.link,
    },
    note: "You'll need to sign in to download it. If you didn't ask for this, change your password and contact us straight away.",
  });

export const googleConnectedEmail = (data: {
  email: string;
  googleEmail: string;
}) =>
  buildEmail({
    subject: 'A Google account was connected to your Muhnro account',
    title: 'Google Connected',
    intro: 'This Google account can now be used to sign in to Muhnro.',
    details: [
      ['Muhnro account', data.email],
      ['Google account', data.googleEmail],
    ],
    note: "If this was you, you don't need to do anything. If it wasn't, disconnect it, change your password and contact us straight away.",
  });

export const dataDeletedEmail = (data: { email: string }) =>
  buildEmail({
    subject: 'Your Muhnro data has been deleted',
    title: 'Data Deleted',
    intro: 'We deleted the data you asked us to. Your account is still open.',
    details: [
      ['Account', data.email],
      ['Deleted', 'Login history, notification settings and cookie settings'],
    ],
    note: "If you didn't ask for this, change your password and contact us straight away.",
  });

export const organizationOwnerChangedEmail = (data: {
  organization: string;
  newOwner: string;
  previousOwner?: string;
}) =>
  buildEmail({
    subject: `${data.organization} has a new owner`,
    title: 'Owner Changed',
    intro: `Muhnro changed the owner of ${data.organization}.`,
    details: [
      ['Organization', data.organization],
      ['New owner', data.newOwner],
      ...(data.previousOwner
        ? [['Previous owner', data.previousOwner] as Detail]
        : []),
    ],
    note: 'The previous owner is now an admin. If you weren’t expecting this, contact us straight away.',
  });

export const organizationSuspendedEmail = (data: {
  organization: string;
  reason: string;
}) =>
  buildEmail({
    subject: `${data.organization} was suspended`,
    title: 'Organization Suspended',
    intro: `Muhnro suspended ${data.organization}. Its members can’t use the services it gives them, and nobody new can join.`,
    details: [
      ['Organization', data.organization],
      ['Reason', data.reason],
    ],
    note: 'Your own account and your members’ accounts still work.',
  });

export const organizationReactivatedEmail = (data: { organization: string }) =>
  buildEmail({
    subject: `${data.organization} is active again`,
    title: 'Organization Reactivated',
    intro: `${data.organization} is no longer suspended. Its members can use its services again.`,
    details: [['Organization', data.organization]],
    note: 'You don’t need to do anything.',
  });

export const organizationJoinRequestedEmail = (data: {
  organization: string;
  organizationUsername: string;
  name: string;
  email: string;
}) =>
  buildEmail({
    subject: `${data.name} wants to join ${data.organization}`,
    title: 'New Join Request',
    intro: `Someone asked to join ${data.organization} on Muhnro.`,
    details: [
      ['Name', data.name],
      ['E-mail', data.email],
    ],
    button: {
      label: 'Review Request',
      url: `${ACCOUNTS_URL}/app/organizations/${data.organizationUsername}/requests`,
    },
    note: 'Only approve people you know. You’re getting this because you own or manage this organization.',
  });

export const organizationJoinApprovedEmail = (data: {
  organization: string;
  organizationUsername: string;
}) =>
  buildEmail({
    subject: `You’re in ${data.organization}`,
    title: 'Request Approved',
    intro: `Your request to join ${data.organization} was approved.`,
    details: [['Organization', data.organization]],
    button: {
      label: 'See Organization',
      url: `${ACCOUNTS_URL}/app/organizations/${data.organizationUsername}`,
    },
    note: 'You keep your own account and login. You can leave the organization at any time.',
  });

export const organizationJoinDeclinedEmail = (data: { organization: string }) =>
  buildEmail({
    subject: `Your request to join ${data.organization}`,
    title: 'Request Declined',
    intro: `${data.organization} declined your request to join.`,
    details: [['Organization', data.organization]],
    note: 'Your own Muhnro account isn’t affected. If you think this is a mistake, contact the organization.',
  });

export const dependentInvitedEmail = (data: {
  parent: string;
  dependent: string;
  dependentUsername: string;
  invitedBy: string;
  message?: string;
}) =>
  buildEmail({
    subject: `${data.parent} wants to be the parent of ${data.dependent}`,
    title: 'New Parent Invitation',
    intro: `${data.parent} invited ${data.dependent} to become one of its dependents.`,
    details: [
      ['Parent', data.parent],
      ['Sent by', data.invitedBy],
      ...(data.message ? [['Message', data.message] as Detail] : []),
    ],
    button: {
      label: 'Review Invitation',
      url: `${ACCOUNTS_URL}/app/organizations/${data.dependentUsername}/parent`,
    },
    note: `If you accept, ${data.parent} can see and manage your members. Nothing changes until you do. You’re getting this because you own ${data.dependent}.`,
  });

export const dependentInviteAcceptedEmail = (data: {
  parent: string;
  parentUsername: string;
  dependent: string;
}) =>
  buildEmail({
    subject: `${data.dependent} accepted your invitation`,
    title: 'Invitation Accepted',
    intro: `${data.dependent} is now a dependent of ${data.parent}.`,
    details: [
      ['Parent', data.parent],
      ['Dependent', data.dependent],
    ],
    button: {
      label: 'See Dependents',
      url: `${ACCOUNTS_URL}/app/organizations/${data.parentUsername}/dependents`,
    },
    note: `${data.dependent} still pays its own bill, and its owner can leave at any time.`,
  });

export const dependentInviteDeclinedEmail = (data: {
  parent: string;
  dependent: string;
}) =>
  buildEmail({
    subject: `${data.dependent} declined your invitation`,
    title: 'Invitation Declined',
    intro: `${data.dependent} won’t become a dependent of ${data.parent}.`,
    details: [
      ['Parent', data.parent],
      ['Invited', data.dependent],
    ],
    note: 'You don’t need to do anything.',
  });

export const parentJoinedEmail = (data: {
  parent: string;
  dependent: string;
}) =>
  buildEmail({
    subject: `${data.dependent} is now part of ${data.parent}`,
    title: 'New Parent Organization',
    intro: `${data.dependent} became a dependent of ${data.parent}. The owners and admins of ${data.parent}, and of any organization above it, can now see and manage the members of ${data.dependent} and every organization below it.`,
    details: [
      ['Organization', data.dependent],
      ['Parent', data.parent],
    ],
    note: 'They can see your name, username and e-mail. Your password, billing and personal services stay private.',
  });

export const parentLeftEmail = (data: { parent: string; dependent: string }) =>
  buildEmail({
    subject: `${data.dependent} left ${data.parent}`,
    title: 'Dependent Left',
    intro: `${data.dependent} is independent again. You can no longer see or manage it, or any organization below it.`,
    details: [
      ['Parent', data.parent],
      ['Dependent', data.dependent],
    ],
    note: 'You don’t need to do anything.',
  });

export const dependentRemovedEmail = (data: {
  parent: string;
  dependent: string;
}) =>
  buildEmail({
    subject: `${data.dependent} is no longer part of ${data.parent}`,
    title: 'Parent Removed',
    intro: `${data.parent} removed ${data.dependent} from its dependents. ${data.dependent} is independent again and keeps its members and its own dependents.`,
    details: [
      ['Organization', data.dependent],
      ['Previous parent', data.parent],
    ],
    note: `${data.parent} can no longer see or manage your members.`,
  });
