import { sendEmail } from '../config/mail.js';
import { ENV } from '../config/env.js';
import { escapeHtml, sanitizeHeader } from '../middleware/sanitize.js';
import { User } from '../models/User.js';

const BRAND_NAME = 'NALMARA FASHION';
const STORE_ADDRESS = 'Q4R8+3FC, 3rd Mile, Near Bus Stop, Thoothukudi, Tamil Nadu, 628008';
const STORE_PHONE = '+91 78712 07631';
const STORE_STITCHING_PHONE = '+91 63831 63609';
const STORE_EMAIL = 'nalmarafashion@gmail.com';
const rawSiteUrl = (ENV.FRONTEND_URL || 'https://www.nalmarafashion.com').replace(/\/$/, '');
const SITE_URL = rawSiteUrl === 'https://nalmarafashion.com' ? 'https://www.nalmarafashion.com' : rawSiteUrl;
const LOGO_URL = `${SITE_URL}/images/nalmara-logo.jpg`;

// Exact Nalmara Fashion Website Theme Tokens
const THEME = {
  plum: '#720156',
  plumDeep: '#4A0D3F',
  plumDarkest: '#3D0231',
  plumBright: '#7B0A60',
  gold: '#E2BF71',
  goldBright: '#FCE8A8',
  goldDeep: '#C8942D',
  canvas: '#FDF5E6',
  ivory: '#FFFDF8',
  cream: '#FAF3E6',
  borderSoft: '#EEDDBB',
  text: '#2B1726',
  textMuted: '#6F4B62',
};

function renderBadge(label: string, tone: 'plum' | 'emerald' | 'rose' | 'amber' = 'plum'): string {
  const styles = {
    plum: `background-color: #FAF3E6; border: 1px solid ${THEME.gold}; color: ${THEME.plum};`,
    emerald: 'background-color: #ECFDF5; border: 1px solid #6EE7B7; color: #065F46;',
    rose: 'background-color: #FFF1F2; border: 1px solid #FDA4AF; color: #9F1239;',
    amber: 'background-color: #FFFBEB; border: 1px solid #FCD34D; color: #92400E;',
  }[tone];

  return `<span style="display: inline-block; padding: 6px 16px; border-radius: 999px; ${styles} font-size: 10.5px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;">${label}</span>`;
}

function renderCtaButton(href: string, label: string): string {
  return `
    <div style="text-align: center; margin: 28px 0 8px 0;">
      <a href="${href}" style="display: inline-block; background: linear-gradient(135deg, ${THEME.plumBright} 0%, ${THEME.plum} 55%, ${THEME.plumDarkest} 100%); color: ${THEME.goldBright}; text-decoration: none; font-size: 12.5px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; padding: 14px 32px; border-radius: 999px; border: 1.5px solid ${THEME.gold}; box-shadow: 0 8px 22px rgba(74, 13, 63, 0.28);">
        ${label}
      </a>
    </div>
  `;
}

function renderInfoRows(rows: Array<{ label: string; value: string }>): string {
  return rows
    .map(
      (r, idx) => `
      <tr>
        <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: ${THEME.textMuted}; text-transform: uppercase; letter-spacing: 0.06em; width: 38%; ${
          idx < rows.length - 1 ? `border-bottom: 1px solid ${THEME.borderSoft};` : ''
        }">${r.label}</td>
        <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: ${THEME.text}; ${
          idx < rows.length - 1 ? `border-bottom: 1px solid ${THEME.borderSoft};` : ''
        }">${r.value}</td>
      </tr>`
    )
    .join('');
}

// Modern Royal Plum & 24K Champagne Gold Boutique Email Shell (Exact Website Color Palette)
export function getEmailShell(title: string, bodyContent: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${THEME.canvas}; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${THEME.text}; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${THEME.canvas}; padding: 28px 12px;">
    <tr>
      <td align="center">
        <!-- Main Royal Boutique Card (600px Max) -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 22px; overflow: hidden; box-shadow: 0 18px 42px rgba(74, 13, 63, 0.16);">

          <!-- Top 24K Gold Accent Strip -->
          <tr>
            <td style="height: 4px; background: linear-gradient(90deg, ${THEME.goldDeep} 0%, ${THEME.goldBright} 50%, ${THEME.goldDeep} 100%); font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Royal Plum Brand Header -->
          <tr>
            <td style="background: linear-gradient(135deg, ${THEME.plumDarkest} 0%, ${THEME.plum} 52%, ${THEME.plumDeep} 100%); padding: 30px 24px 26px 24px; text-align: center; border-bottom: 2px solid ${THEME.gold};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <img src="${LOGO_URL}" alt="NALMARA FASHION" width="56" height="56" style="display: block; width: 56px; height: 56px; border-radius: 50%; border: 2px solid ${THEME.gold}; margin: 0 auto 12px auto; object-fit: cover; background-color: #2A0020;" />
                    <span style="display: inline-block; padding: 4px 14px; border-radius: 999px; background-color: rgba(255, 253, 248, 0.1); border: 1px solid ${THEME.gold}; color: ${THEME.goldBright}; font-size: 9.5px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase;">
                      ✦ THOOTHUKUDI ROYAL BOUTIQUE ✦
                    </span>
                    <h1 style="margin: 12px 0 3px 0; color: #FFFFFF; font-size: 26px; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
                      NALMARA
                    </h1>
                    <p style="margin: 0 0 8px 0; color: ${THEME.goldBright}; font-size: 10px; font-weight: 700; letter-spacing: 0.36em; text-transform: uppercase;">
                      &mdash;&nbsp; FASHION &nbsp;&mdash;
                    </p>
                    <p style="margin: 0; color: #F5E1EC; font-size: 11.5px; letter-spacing: 0.05em;">
                      Handpicked Silk Sarees &bull; Girls Party Gowns &bull; Bespoke Stitching
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Email Body Content -->
          <tr>
            <td style="padding: 32px 28px; background-color: ${THEME.ivory};">
              ${bodyContent}
            </td>
          </tr>

          <!-- Quick Boutique Links Bar -->
          <tr>
            <td style="background-color: ${THEME.cream}; padding: 14px 20px; text-align: center; border-top: 1px solid ${THEME.borderSoft};">
              <a href="${SITE_URL}/shop" style="color: ${THEME.plum}; text-decoration: none; font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; margin: 0 10px;">Shop Sarees</a>
              <span style="color: ${THEME.goldDeep};">&bull;</span>
              <a href="${SITE_URL}/stitching-services" style="color: ${THEME.plum}; text-decoration: none; font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; margin: 0 10px;">Stitching Services</a>
              <span style="color: ${THEME.goldDeep};">&bull;</span>
              <a href="${SITE_URL}/track-order" style="color: ${THEME.plum}; text-decoration: none; font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; margin: 0 10px;">Track Order</a>
              <span style="color: ${THEME.goldDeep};">&bull;</span>
              <a href="https://wa.me/917871207631" style="color: ${THEME.plum}; text-decoration: none; font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; margin: 0 10px;">WhatsApp</a>
            </td>
          </tr>

          <!-- Royal Plum Footer -->
          <tr>
            <td style="background: linear-gradient(180deg, ${THEME.plumDeep} 0%, #2A0020 100%); padding: 24px; text-align: center; border-top: 2px solid ${THEME.gold}; color: ${THEME.goldBright};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.7; color: #F5E6EF;">
                    <p style="margin: 0 0 6px 0; font-weight: 700; color: ${THEME.goldBright}; font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.14em;">
                      ${BRAND_NAME} &bull; Your Design, Our Craft
                    </p>
                    <p style="margin: 0 0 8px 0; color: #ECD7E3; font-size: 11.5px;">
                      📍 ${STORE_ADDRESS}
                    </p>
                    <p style="margin: 0 0 10px 0; color: #ECD7E3; font-size: 11.5px;">
                      📞 Orders: <a href="tel:${STORE_PHONE}" style="color: ${THEME.goldBright}; text-decoration: none; font-weight: 600;">${STORE_PHONE}</a>
                      &nbsp;|&nbsp;
                      ✂️ Stitching: <a href="tel:${STORE_STITCHING_PHONE}" style="color: ${THEME.goldBright}; text-decoration: none; font-weight: 600;">${STORE_STITCHING_PHONE}</a>
                      <br/>
                      ✉️ <a href="mailto:${STORE_EMAIL}" style="color: ${THEME.goldBright}; text-decoration: none;">${STORE_EMAIL}</a>
                      &nbsp;|&nbsp;
                      🌐 <a href="${SITE_URL}" style="color: ${THEME.goldBright}; text-decoration: none;">www.nalmarafashion.com</a>
                    </p>
                    <p style="margin: 0; font-size: 10.5px; color: #CFAEC0;">
                      © ${new Date().getFullYear()} ${BRAND_NAME}, Thoothukudi. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// ============================================================================
// 1. WELCOME EMAIL (New User Registration)
// ============================================================================
export async function sendWelcomeEmail(user: {
  firstName: string;
  lastName?: string;
  email: string;
}): Promise<void> {
  const customerName = user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Valued Patron';
  const safeName = escapeHtml(customerName);
  const safeEmail = escapeHtml(user.email);
  const shopUrl = `${SITE_URL}/shop`;

  const html = getEmailShell(
    'Welcome to NALMARA FASHION',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('✦ Welcome to the Nalmara Family')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 23px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Vanakkam, ${safeName}! 🌸
        </h2>
        <p style="margin: 0; font-size: 13.5px; color: ${THEME.textMuted};">
          Your Royal Patron account is ready at <strong>NALMARA FASHION</strong>.
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 18px 0;">
        Thank you for joining our Thoothukudi boutique family. Discover handpicked silk &amp; designer sarees, adorable kids party wear gowns, and bespoke bridal Aari blouse stitching crafted with love.
      </p>

      <!-- Modern Highlights Card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 16px; overflow: hidden; margin: 18px 0;">
        <tr>
          <td style="background-color: ${THEME.cream}; padding: 11px 16px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 11px; font-weight: 700; color: ${THEME.plum}; text-transform: uppercase; letter-spacing: 0.14em;">
            ✦ What Awaits You at Nalmara
          </td>
        </tr>
        <tr>
          <td style="padding: 16px 18px;">
            <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: ${THEME.text}; line-height: 1.85;">
              <li><strong>Trending Silk &amp; Designer Sarees:</strong> Handpicked festive &amp; bridal drapes.</li>
              <li><strong>Kids Wear &amp; Party Gowns:</strong> Adorable birthday frocks &amp; pattu pavadai sets.</li>
              <li><strong>Bespoke Stitching Atelier:</strong> Aari bridal blouses, custom chudithars &amp; saree pre-pleating.</li>
              <li><strong>Fast Tamil Nadu Delivery:</strong> Quality-checked and dispatched from Thoothukudi.</li>
            </ul>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${THEME.cream}; border: 1px solid ${THEME.borderSoft}; border-radius: 12px; margin-top: 14px;">
        <tr>
          <td style="padding: 12px 16px; font-size: 12.5px; color: ${THEME.textMuted}; line-height: 1.6;">
            Registered Email: <strong style="color: ${THEME.plumDeep};">${safeEmail}</strong><br/>
            Save favourites to your wishlist, track orders live, and manage delivery addresses anytime.
          </td>
        </tr>
      </table>

      ${renderCtaButton(shopUrl, 'Explore Handpicked Collections →')}
    `
  );

  const text = `Vanakkam & Welcome to NALMARA FASHION, ${customerName}!\n\nThank you for creating an account with us. Your registered email is: ${user.email}.\n\nExplore our handpicked silk sarees, kids gowns, and bespoke stitching atelier at: ${shopUrl}\n\nStore Address: ${STORE_ADDRESS}\nWhatsApp Assistance: ${STORE_PHONE}`;

  await sendEmail({
    to: user.email,
    subject: 'Vanakkam & Welcome to NALMARA FASHION • Tradition Woven in Elegance',
    text,
    html,
  });
}

// ============================================================================
// 2. CHANGE PASSWORD / SECURITY ALERT EMAIL
// ============================================================================
export async function sendPasswordChangedEmail(user: {
  firstName: string;
  email: string;
}): Promise<void> {
  const customerName = escapeHtml(user.firstName || 'Valued Patron');
  const timestamp = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const resetUrl = `${SITE_URL}/forgot-password`;

  const html = getEmailShell(
    'Password Updated - NALMARA FASHION',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('🔒 Security Confirmation', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Password Updated Successfully
        </h2>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 16px 0;">
        Vanakkam ${customerName},<br/><br/>
        Your <strong>NALMARA FASHION</strong> account password was updated on <strong>${timestamp} (IST)</strong>.
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-left: 4px solid ${THEME.plum}; border-radius: 12px; margin: 18px 0;">
        <tr>
          <td style="padding: 14px 16px; font-size: 13px; color: ${THEME.plumDeep}; line-height: 1.6;">
            <strong>Did you make this change?</strong><br/>
            If you updated your password, no further action is needed.
          </td>
        </tr>
      </table>

      <p style="font-size: 13px; line-height: 1.65; color: #9F1239; margin: 0 0 16px 0;">
        ⚠️ <strong>If you did not perform this action</strong>, reset your password immediately to protect your account:
      </p>

      ${renderCtaButton(resetUrl, 'Secure My Account →')}
    `
  );

  const text = `Hello ${user.firstName || 'Valued Patron'},\n\nYour NALMARA FASHION account password was changed on ${timestamp} (IST).\n\nIf you did this, no further action is needed.\nIf you did NOT authorize this change, please reset your password immediately at: ${resetUrl}\n\nSupport: ${STORE_EMAIL} | ${STORE_PHONE}`;

  await sendEmail({
    to: user.email,
    subject: 'Security Alert: Password Changed Successfully • NALMARA FASHION',
    text,
    html,
  });
}

// ============================================================================
// 3. FORGOT PASSWORD / PASSWORD RESET REQUEST EMAIL
// ============================================================================
export async function sendPasswordResetEmail(
  user: { firstName: string; email: string },
  resetUrl: string
): Promise<void> {
  const customerName = escapeHtml(user.firstName || 'Valued Patron');
  const safeEmail = escapeHtml(user.email);

  const html = getEmailShell(
    'Password Reset Request - NALMARA FASHION',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('🔑 Password Reset', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Reset Your Password
        </h2>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 18px 0;">
        Vanakkam ${customerName},<br/><br/>
        We received a request to reset the password for your <strong>NALMARA FASHION</strong> account (<strong>${safeEmail}</strong>). Click the button below to choose a new password:
      </p>

      ${renderCtaButton(resetUrl, 'Reset My Password →')}

      <p style="font-size: 12px; line-height: 1.6; color: ${THEME.textMuted}; margin: 20px 0 0 0;">
        Or copy and paste this link into your browser:<br/>
        <a href="${resetUrl}" style="color: ${THEME.plum}; word-break: break-all;">${resetUrl}</a>
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-radius: 12px; margin: 20px 0 0 0;">
        <tr>
          <td style="padding: 13px 16px; font-size: 12px; color: ${THEME.textMuted}; line-height: 1.6;">
            ⏳ <strong>Security Note:</strong> This link is single-use and expires in <strong>1 hour</strong>. If you didn&apos;t request this, you can safely ignore this email.
          </td>
        </tr>
      </table>
    `
  );

  const text = `Hello ${user.firstName || 'Valued Patron'},\n\nYou requested a password reset for your NALMARA FASHION account.\n\nClick the link below to set a new password:\n${resetUrl}\n\nThis link will expire in 1 hour.\nIf you did not make this request, you can safely ignore this email.`;

  await sendEmail({
    to: user.email,
    subject: 'Password Reset Request • NALMARA FASHION',
    text,
    html,
  });
}

// ============================================================================
// 4. ORDER PLACED / CONFIRMATION EMAIL
// ============================================================================
export async function sendOrderPlacedEmail(
  order: any,
  customerEmail?: string
): Promise<void> {
  let recipient =
    customerEmail ||
    order.shippingAddress?.email ||
    order.guestEmail ||
    order.user?.email;

  if (!recipient && order.user && typeof order.user !== 'object') {
    const dbUser = await User.findById(order.user).select('email firstName lastName').lean();
    if (dbUser?.email) recipient = dbUser.email;
  } else if (!recipient && order.user && !order.user.email) {
    const dbUser = await User.findById(order.user).select('email firstName lastName').lean();
    if (dbUser?.email) recipient = dbUser.email;
  }

  if (!recipient) {
    console.warn('[Mail Service] Cannot send Order Placed email: No recipient email found for order', order.orderNumber);
    return;
  }

  const customerName = escapeHtml(order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron');
  const trackUrl = `${SITE_URL}/track-order?id=${order.orderNumber}`;
  const paymentMethodLabel = order.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : order.paymentMethod?.toUpperCase() || 'Prepaid Online';

  const itemsHtml = (order.items || [])
    .map(
      (item: any) => `
        <tr>
          <td style="padding: 12px 12px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; color: ${THEME.text};">
            <strong style="color: ${THEME.plumDeep};">${escapeHtml(item.name)}</strong>
            ${item.sku ? `<br><span style="font-size: 10.5px; color: ${THEME.textMuted};">SKU: ${escapeHtml(item.sku)}</span>` : ''}
          </td>
          <td align="center" style="padding: 12px 10px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; color: ${THEME.textMuted}; font-weight: 600;">
            ${item.quantity}
          </td>
          <td align="right" style="padding: 12px 12px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; font-weight: 700; color: ${THEME.plum};">
            ₹${Number(item.price * item.quantity).toLocaleString('en-IN')}
          </td>
        </tr>
      `
    )
    .join('');

  const shippingAddr = order.shippingAddress;
  const addressStr = shippingAddr
    ? escapeHtml(
        `${shippingAddr.addressLine1}${shippingAddr.addressLine2 ? ', ' + shippingAddr.addressLine2 : ''}, ${shippingAddr.city}, ${shippingAddr.state} - ${shippingAddr.postalCode}. Phone: ${shippingAddr.phone}`
      )
    : 'Provided at checkout';

  const html = getEmailShell(
    `Order Confirmed: #${order.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 24px;">
        ${renderBadge('✓ Order Confirmed', 'emerald')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Thank You for Your Order, ${customerName}!
        </h2>
        <p style="margin: 0; font-size: 13px; color: ${THEME.textMuted};">
          Order Reference: <strong style="color: ${THEME.plum}; font-family: monospace; font-size: 14px;">#${escapeHtml(order.orderNumber)}</strong>
        </p>
      </div>

      <p style="font-size: 13.5px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 20px 0;">
        We have received your order at our <strong>Thoothukudi boutique</strong>. Our team is carefully inspecting and packing your parcel for safe delivery.
      </p>

      <!-- Order Summary Table -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 16px 0; background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden;">
        <thead>
          <tr style="background: linear-gradient(90deg, ${THEME.plumDeep} 0%, ${THEME.plum} 100%); color: ${THEME.goldBright};">
            <th align="left" style="padding: 11px 12px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.12em;">Item</th>
            <th align="center" style="padding: 11px 10px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.12em;">Qty</th>
            <th align="right" style="padding: 11px 12px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.12em;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" align="right" style="padding: 10px 12px 4px 12px; font-size: 12px; color: ${THEME.textMuted};">Subtotal:</td>
            <td align="right" style="padding: 10px 12px 4px 12px; font-size: 12.5px; color: ${THEME.text}; font-weight: 600;">₹${Number(order.subtotal || order.total).toLocaleString('en-IN')}</td>
          </tr>
          ${
            order.discount > 0
              ? `<tr>
                  <td colspan="2" align="right" style="padding: 4px 12px; font-size: 12px; color: #065F46;">Coupon Discount (${escapeHtml(order.couponCode || 'APPLIED')}):</td>
                  <td align="right" style="padding: 4px 12px; font-size: 12.5px; color: #065F46; font-weight: 600;">-₹${Number(order.discount).toLocaleString('en-IN')}</td>
                </tr>`
              : ''
          }
          <tr>
            <td colspan="2" align="right" style="padding: 4px 12px 10px 12px; font-size: 12px; color: ${THEME.textMuted};">Shipping Fee:</td>
            <td align="right" style="padding: 4px 12px 10px 12px; font-size: 12.5px; color: ${THEME.text}; font-weight: 600;">
              ${order.shippingFee === 0 || !order.shippingFee ? '<span style="color: #065F46; font-weight: 700;">FREE</span>' : '₹' + Number(order.shippingFee).toLocaleString('en-IN')}
            </td>
          </tr>
          <tr style="background-color: ${THEME.cream};">
            <td colspan="2" align="right" style="padding: 13px 12px; font-size: 13.5px; font-weight: 700; color: ${THEME.plumDeep}; border-top: 1.5px solid ${THEME.gold};">Grand Total:</td>
            <td align="right" style="padding: 13px 12px; font-size: 16px; font-weight: 800; color: ${THEME.plum}; border-top: 1.5px solid ${THEME.gold};">₹${Number(order.total).toLocaleString('en-IN')}</td>
          </tr>
        </tfoot>
      </table>

      <!-- Delivery & Payment Details -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-top: 18px;">
        ${renderInfoRows([
          { label: '📍 Delivery Address', value: addressStr },
          { label: '💳 Payment Method', value: escapeHtml(paymentMethodLabel) },
        ])}
      </table>

      ${renderCtaButton(trackUrl, 'Track Your Live Delivery →')}
    `
  );

  const text = `Thank you for your order, ${order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron'}!\n\nOrder Number: #${order.orderNumber}\nTotal Amount: ₹${Number(order.total).toLocaleString('en-IN')}\nPayment: ${paymentMethodLabel}\n\nTrack your parcel anytime at: ${trackUrl}\n\nStore Address: ${STORE_ADDRESS}\nWhatsApp Support: ${STORE_PHONE}`;

  await sendEmail({
    to: recipient,
    subject: `Order Confirmed: #${order.orderNumber} • NALMARA FASHION`,
    text,
    html,
  });
}

// ============================================================================
// 5. ORDER STATUS UPDATE EMAIL
// ============================================================================
export async function sendOrderStatusUpdateEmail(
  order: any,
  newStatus: string,
  note?: string,
  trackingNumber?: string,
  customerEmail?: string
): Promise<void> {
  const recipient = customerEmail || order.shippingAddress?.email || order.user?.email;
  if (!recipient) {
    console.warn('[Mail Service] Cannot send Order Status Update email: No recipient email found for order', order.orderNumber);
    return;
  }

  const customerName = escapeHtml(order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron');
  const trackUrl = `${SITE_URL}/track-order?id=${order.orderNumber}`;
  const effectiveTracking = trackingNumber || order.trackingNumber;

  let badgeTone: 'plum' | 'emerald' | 'rose' | 'amber' = 'plum';
  let statusHeading = `Your Order #${escapeHtml(order.orderNumber)} is now ${escapeHtml(newStatus)}`;
  let statusMessage = note ? escapeHtml(note) : `Your order status has been updated to ${escapeHtml(newStatus)}.`;

  switch (newStatus) {
    case 'Processing':
      badgeTone = 'amber';
      statusHeading = `Order #${escapeHtml(order.orderNumber)} is Being Prepared`;
      statusMessage = note ? escapeHtml(note) : 'Our boutique team in Thoothukudi is carefully preparing, steaming, and quality-checking your saree and outfits.';
      break;
    case 'Packed':
      badgeTone = 'plum';
      statusHeading = `Your Parcel is Packed & Ready for Courier Handover`;
      statusMessage = note ? escapeHtml(note) : 'Your items have been safely packed in our signature moisture-proof royal packaging with quality seals intact.';
      break;
    case 'Shipped':
      badgeTone = 'emerald';
      statusHeading = `Your Order #${escapeHtml(order.orderNumber)} is On the Way! 🚚`;
      statusMessage = note ? escapeHtml(note) : 'Your parcel has been handed over to our courier partner and is traveling to your delivery address.';
      break;
    case 'Delivered':
      badgeTone = 'emerald';
      statusHeading = `Your Parcel Has Been Delivered! 🌸`;
      statusMessage = note ? escapeHtml(note) : 'Your NALMARA FASHION parcel has been successfully delivered. We hope you adore your new attire!';
      break;
    case 'Cancelled':
      badgeTone = 'rose';
      statusHeading = `Order #${escapeHtml(order.orderNumber)} Cancellation Notice`;
      statusMessage = note ? escapeHtml(note) : 'This order has been cancelled. If any online payment was made, your refund will be processed back to your original source.';
      break;
  }

  const html = getEmailShell(
    `Order Update: #${order.orderNumber} is ${newStatus}`,
    `
      <div style="text-align: center; margin-bottom: 24px;">
        ${renderBadge(`● Status: ${escapeHtml(newStatus)}`, badgeTone)}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 21px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          ${statusHeading}
        </h2>
        <p style="margin: 0; font-size: 13px; color: ${THEME.textMuted};">
          Order Reference: <strong style="color: ${THEME.plum}; font-family: monospace; font-size: 14px;">#${escapeHtml(order.orderNumber)}</strong>
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 20px 0;">
        Vanakkam ${customerName},<br/><br/>
        ${statusMessage}
      </p>

      ${
        effectiveTracking
          ? `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${THEME.cream}; border: 1.5px solid ${THEME.gold}; border-radius: 14px; margin: 18px 0; text-align: center;">
              <tr>
                <td style="padding: 18px;">
                  <p style="margin: 0 0 4px 0; font-size: 10.5px; font-weight: 700; color: ${THEME.plum}; text-transform: uppercase; letter-spacing: 0.16em;">
                    📦 Courier Tracking Reference
                  </p>
                  <p style="margin: 0 0 6px 0; font-family: monospace; font-size: 17px; font-weight: 700; color: ${THEME.plumDeep}; letter-spacing: 0.08em;">
                    ${escapeHtml(effectiveTracking)}
                  </p>
                  <p style="margin: 0; font-size: 11px; color: ${THEME.textMuted};">
                    Dispatched from Thoothukudi via Express Partner
                  </p>
                </td>
              </tr>
            </table>
          `
          : ''
      }

      ${renderCtaButton(trackUrl, 'View Live Tracking →')}
    `
  );

  const text = `Order Update for #${order.orderNumber}:\n\nStatus: ${newStatus}\n${note || statusMessage}\n${effectiveTracking ? `Tracking Number: ${effectiveTracking}\n` : ''}\nTrack online at: ${trackUrl}\n\nStore Address: ${STORE_ADDRESS}\nSupport Phone / WhatsApp: ${STORE_PHONE}`;

  await sendEmail({
    to: recipient,
    subject: `Order Update: #${order.orderNumber} is now ${newStatus} • NALMARA FASHION`,
    text,
    html,
  });
}

// ============================================================================
// 6. ADMIN ALERTS & NOTIFICATIONS
// ============================================================================

/**
 * 6A. Alert Admin when a new customer order is placed (Prepaid / COD / Razorpay)
 */
export async function sendAdminOrderPlacedNotification(order: any): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const customerName = order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron';
  const customerPhone = order.shippingAddress?.phone || order.user?.phone || 'Not provided';
  const customerEmail =
    order.shippingAddress?.email || order.guestEmail || order.user?.email || 'Not provided';
  const paymentMethodLabel = order.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : order.paymentMethod?.toUpperCase() || 'Prepaid Online';

  const itemsHtml = (order.items || [])
    .map(
      (item: any) => `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; color: ${THEME.text};">
            <strong style="color: ${THEME.plumDeep};">${escapeHtml(item.name)}</strong>
            ${item.sku ? `<br><span style="font-size: 10.5px; color: ${THEME.textMuted};">SKU: ${escapeHtml(item.sku)}</span>` : ''}
          </td>
          <td align="center" style="padding: 10px 10px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; color: ${THEME.textMuted}; font-weight: 600;">
            ${item.quantity}
          </td>
          <td align="right" style="padding: 10px 12px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 13px; font-weight: 700; color: ${THEME.plum};">
            ₹${Number(item.price * item.quantity).toLocaleString('en-IN')}
          </td>
        </tr>
      `
    )
    .join('');

  const shippingAddr = order.shippingAddress;
  const addressStr = shippingAddr
    ? `${shippingAddr.fullName}, ${shippingAddr.addressLine1}${shippingAddr.addressLine2 ? ', ' + shippingAddr.addressLine2 : ''}, ${shippingAddr.city}, ${shippingAddr.state} - ${shippingAddr.postalCode}`
    : 'Provided at checkout';

  const html = getEmailShell(
    `NEW ORDER RECEIVED: #${order.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('🚨 New Order Alert', 'rose')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Order #${escapeHtml(order.orderNumber)} Received!
        </h2>
        <p style="margin: 0; font-size: 15px; color: #065F46; font-weight: 700;">
          ₹${Number(order.total).toLocaleString('en-IN')} &bull; ${escapeHtml(paymentMethodLabel)}
        </p>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-bottom: 18px;">
        ${renderInfoRows([
          { label: '👤 Customer', value: escapeHtml(customerName) },
          { label: '📞 Phone', value: escapeHtml(customerPhone) },
          { label: '✉️ Email', value: `<a href="mailto:${escapeHtml(customerEmail)}" style="color: ${THEME.plum}; text-decoration: none;">${escapeHtml(customerEmail)}</a>` },
          { label: '📍 Delivery', value: escapeHtml(addressStr) },
        ])}
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden;">
        <thead>
          <tr style="background: linear-gradient(90deg, ${THEME.plumDeep} 0%, ${THEME.plum} 100%); color: ${THEME.goldBright};">
            <th align="left" style="padding: 10px 12px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.1em;">Item</th>
            <th align="center" style="padding: 10px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.1em;">Qty</th>
            <th align="right" style="padding: 10px 12px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.1em;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: `🚨 [NEW ORDER #${order.orderNumber}] ₹${Number(order.total).toLocaleString('en-IN')} - ${customerName}`,
    text: `New Order #${order.orderNumber} received!\nCustomer: ${customerName} (${customerPhone})\nTotal: ₹${order.total}\nPayment: ${paymentMethodLabel}\nAddress: ${addressStr}`,
    html,
  });
}

/**
 * 6B. Alert Admin when a new customer registers on the store
 */
export async function sendAdminNewCustomerNotification(user: any): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'New Patron';

  const html = getEmailShell(
    `New Customer Registration: ${fullName}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('✨ New Patron Registered', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 21px; color: ${THEME.plumDeep}; margin: 14px 0 4px 0;">
          ${escapeHtml(fullName)} Joined Nalmara Fashion!
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden;">
        ${renderInfoRows([
          { label: '👤 Full Name', value: escapeHtml(fullName) },
          { label: '✉️ Email', value: `<a href="mailto:${escapeHtml(user.email)}" style="color: ${THEME.plum}; text-decoration: none;">${escapeHtml(user.email)}</a>` },
          { label: '📞 Phone', value: escapeHtml(user.phone || 'Not provided') },
          { label: '🕒 Registered On', value: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) },
        ])}
      </table>
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: `✨ [New Customer] ${fullName} (${user.email}) registered`,
    text: `New customer registered: ${fullName}\nEmail: ${user.email}\nPhone: ${user.phone || 'N/A'}`,
    html,
  });
}

/**
 * 6C. Alert Admin when a customer writes a product review
 */
export async function sendAdminReviewNotification(review: any, product: any, user: any): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const reviewerName = user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Patron';

  const html = getEmailShell(
    `New Product Review: ${review.rating} Stars`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge(`★ ${review.rating} / 5 Stars Review`, 'amber')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 21px; color: ${THEME.plumDeep}; margin: 14px 0 4px 0;">
          New Feedback on ${escapeHtml(product?.name || 'Handloom Collection')}
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-bottom: 16px;">
        ${renderInfoRows([
          { label: '🛍️ Product', value: `${escapeHtml(product?.name || 'Product')} (SKU: ${escapeHtml(product?.sku || 'N/A')})` },
          { label: '👤 Reviewer', value: `${escapeHtml(reviewerName)} (${escapeHtml(user?.email || 'Verified Buyer')})` },
          { label: '⭐ Rating', value: `${review.rating} / 5` },
        ])}
      </table>

      <div style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-left: 4px solid ${THEME.plum}; border-radius: 12px; padding: 16px 18px;">
        <p style="margin: 0 0 6px 0; font-size: 13.5px; font-weight: 700; color: ${THEME.plum};">
          &ldquo;${escapeHtml(review.title || '')}&rdquo;
        </p>
        <p style="margin: 0; font-size: 13.5px; color: ${THEME.text}; line-height: 1.65; font-style: italic;">
          ${escapeHtml(review.comment || '')}
        </p>
      </div>
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: `⭐ [New Review - ${review.rating}★] "${review.title}" on ${product?.name || 'Product'}`,
    text: `New review on ${product?.name || 'Product'} by ${reviewerName}:\nRating: ${review.rating}/5\nTitle: ${review.title}\nComment: ${review.comment}`,
    html,
  });
}

/**
 * 6D. Alert Admin and Welcome Subscriber for Newsletter
 */
export async function sendAdminNewsletterNotification(subscriberEmail: string): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const safeSubEmail = escapeHtml(subscriberEmail);

  const html = getEmailShell(
    'New Newsletter Subscriber',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('💌 VIP Couture Circle', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 21px; color: ${THEME.plumDeep}; margin: 14px 0 4px 0;">
          New Newsletter Subscriber!
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden;">
        ${renderInfoRows([
          { label: '✉️ Subscriber Email', value: `<a href="mailto:${safeSubEmail}" style="color: ${THEME.plum}; text-decoration: none;">${safeSubEmail}</a>` },
          { label: '🕒 Subscribed On', value: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) },
        ])}
      </table>
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: `💌 [New Newsletter Subscriber] ${subscriberEmail}`,
    text: `New subscriber joined Nalmara VIP newsletter: ${subscriberEmail}`,
    html,
  });

  try {
    const subscriberHtml = getEmailShell(
      'Welcome to Nalmara Couture Circle',
      `
        <div style="text-align: center; margin-bottom: 22px;">
          ${renderBadge('👑 Welcome to the Couture Circle', 'plum')}
          <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
            Thank You for Subscribing!
          </h2>
          <p style="margin: 0; font-size: 13px; color: ${THEME.textMuted};">
            You are now part of our exclusive Thoothukudi boutique circle.
          </p>
        </div>

        <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 18px 0;">
          As a valued subscriber, you&apos;ll receive early previews of our trending silk sarees, festive kids wear gowns, and bespoke bridal Aari blouse collections before public release.
        </p>

        ${renderCtaButton(`${SITE_URL}/shop`, 'Explore Saree Collections →')}
      `
    );

    await sendEmail({
      to: subscriberEmail,
      subject: `Welcome to Nalmara Fashion Couture Circle 👑`,
      text: `Welcome to Nalmara Fashion! Thank you for subscribing to our exclusive updates.\nExplore our collections at: ${SITE_URL}/shop`,
      html: subscriberHtml,
    });
  } catch (err) {
    console.error('[Mail Service] Failed to send subscriber welcome email:', err);
  }
}

// ============================================================================
// 7. CONTACT FORM ENQUIRY EMAILS (Admin Alert + Customer Acknowledgment)
// ============================================================================
export async function sendContactEnquiryEmails(params: {
  name: string;
  email: string;
  phone?: string;
  enquiryType?: string;
  message: string;
}): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const safeName = escapeHtml(params.name.slice(0, 120));
  const safeEmail = escapeHtml(params.email);
  const safePhone = escapeHtml((params.phone || 'Not provided').slice(0, 30));
  const safeType = escapeHtml((params.enquiryType || 'General Enquiry').slice(0, 80));
  const safeMessage = escapeHtml(params.message.slice(0, 2000)).replace(/\n/g, '<br/>');

  // 1. Admin Notification Email
  const adminHtml = getEmailShell(
    `New Contact Enquiry — ${params.name}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('💌 New Contact Enquiry', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 4px 0;">
          Enquiry from ${safeName}
        </h2>
        <p style="margin: 0; font-size: 13px; color: ${THEME.textMuted};">
          Topic: <strong style="color: ${THEME.plum};">${safeType}</strong>
        </p>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-bottom: 18px;">
        ${renderInfoRows([
          { label: '👤 Customer Name', value: safeName },
          { label: '✉️ Email', value: `<a href="mailto:${safeEmail}" style="color: ${THEME.plum}; text-decoration: none;">${safeEmail}</a>` },
          { label: '📞 Phone / WhatsApp', value: safePhone },
          { label: '🏷️ Enquiry Type', value: safeType },
        ])}
      </table>

      <div style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-left: 4px solid ${THEME.plum}; border-radius: 12px; padding: 16px 18px; margin-bottom: 18px;">
        <p style="margin: 0 0 6px 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: ${THEME.plum};">
          Customer Message
        </p>
        <p style="margin: 0; font-size: 14px; line-height: 1.65; color: ${THEME.text};">
          ${safeMessage}
        </p>
      </div>

      ${renderCtaButton(`mailto:${safeEmail}?subject=${encodeURIComponent(`Re: Your NALMARA FASHION Enquiry (${params.enquiryType || 'General'})`)}`, `Reply to ${safeName} →`)}
    `
  );

  // 2. Customer Acknowledgment Email
  const customerHtml = getEmailShell(
    'We Received Your Enquiry — NALMARA FASHION',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('✦ Enquiry Confirmed', 'emerald')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 6px 0;">
          Vanakkam, ${safeName}! 🌸
        </h2>
        <p style="margin: 0; font-size: 13.5px; color: ${THEME.textMuted};">
          Thank you for contacting <strong>NALMARA FASHION</strong>.
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: ${THEME.text}; margin: 0 0 18px 0;">
        Our boutique concierge team in Thoothukudi has received your enquiry regarding <strong>${safeType}</strong>. A dedicated stylist or master tailor will review your message and respond within <strong>24 business hours</strong>.
      </p>

      <div style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-left: 4px solid ${THEME.plum}; border-radius: 12px; padding: 16px 18px; margin-bottom: 20px;">
        <p style="margin: 0 0 6px 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: ${THEME.plum};">
          Your Submitted Message
        </p>
        <p style="margin: 0; font-size: 13.5px; line-height: 1.65; color: ${THEME.text}; font-style: italic;">
          &ldquo;${safeMessage}&rdquo;
        </p>
      </div>

      ${renderCtaButton(`${SITE_URL}/shop`, 'Explore Our Collections →')}
    `
  );

  await Promise.allSettled([
    sendEmail({
      to: adminEmail,
      subject: sanitizeHeader(`💌 [NALMARA Enquiry] ${params.enquiryType || 'General'} — ${params.name}`),
      text: `New Contact Enquiry\nName: ${params.name}\nEmail: ${params.email}\nPhone: ${params.phone || 'Not provided'}\nType: ${params.enquiryType || 'General'}\nMessage: ${params.message}`,
      html: adminHtml,
    }),
    sendEmail({
      to: params.email,
      subject: `Thank you for contacting NALMARA FASHION • Enquiry Received`,
      text: `Vanakkam ${params.name},\n\nThank you for reaching out to NALMARA FASHION regarding ${params.enquiryType || 'General'}. Our team will get back to you within 24 hours.\n\nOrders: ${STORE_PHONE} | Stitching: ${STORE_STITCHING_PHONE}`,
      html: customerHtml,
    }),
  ]);
}

// ============================================================================
// 8. STITCHING SERVICES BOOKING EMAIL (Admin Alert Only)
// ============================================================================
export async function sendStitchingBookingEmails(params: {
  orderNumber: string;
  measurementCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerAddress: string;
  categoryName: string;
  measurementSummary: string;
  specifications: string;
  liningType?: string;
  estimatedDispatchDate: string;
  stitchingCharge: number;
  notes?: string;
}): Promise<void> {
  const adminEmail = ENV.ADMIN_EMAIL || STORE_EMAIL;
  const safeOrderNo = escapeHtml(params.orderNumber);
  const safeMeasCode = escapeHtml(params.measurementCode);
  const safeName = escapeHtml(params.customerName);
  const safePhone = escapeHtml(params.customerPhone);
  const safeEmail = params.customerEmail ? escapeHtml(params.customerEmail) : '';
  const safeAddress = escapeHtml(params.customerAddress || 'Thoothukudi');
  const safeCategory = escapeHtml(params.categoryName);
  const safeMeas = escapeHtml(params.measurementSummary || 'Online Custom Measurement');
  const safeSpecs = escapeHtml(params.specifications || 'Standard Couture Finish');
  const safeLining = escapeHtml(params.liningType || 'Pure Mulmul Cotton (Pre-Washed)');
  const safeDispatch = escapeHtml(params.estimatedDispatchDate);
  const safeCharge = Number(params.stitchingCharge || 0).toLocaleString('en-IN');
  const safeNotes = params.notes ? escapeHtml(params.notes).replace(/\n/g, '<br/>') : '';

  const customerRows: Array<{ label: string; value: string }> = [
    { label: '👤 Customer', value: safeName },
    { label: '📞 Phone / WhatsApp', value: safePhone },
    ...(safeEmail ? [{ label: '✉️ Email', value: safeEmail }] : []),
    { label: '📍 City / Address', value: safeAddress },
  ];

  const tailoringRows: Array<{ label: string; value: string }> = [
    { label: '✂️ Service', value: safeCategory },
    { label: '🧵 Specifications', value: safeSpecs },
    { label: '🪡 Lining', value: safeLining },
    { label: '📏 Measurements', value: safeMeas },
    { label: '📅 Est. Dispatch', value: safeDispatch },
    { label: '💰 Est. Charge', value: `<strong style="color: ${THEME.plum}; font-size: 14px;">₹${safeCharge}</strong>` },
  ];

  // Admin Stitching Request Alert Email (Admin Only — no customer email on form submit)
  const adminHtml = getEmailShell(
    `New Stitching Request #${params.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        ${renderBadge('✂️ New Website Stitching Request (Pending Approval)', 'plum')}
        <h2 style="font-family: Georgia, 'Times New Roman', serif; font-size: 22px; color: ${THEME.plumDeep}; margin: 14px 0 4px 0;">
          ${safeCategory}
        </h2>
        <p style="margin: 0; font-size: 13px; color: ${THEME.plum}; font-weight: 700;">
          Request #${safeOrderNo} &bull; Measurement ID: ${safeMeasCode}
        </p>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-bottom: 16px;">
        ${renderInfoRows(customerRows)}
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border: 1.5px solid ${THEME.gold}; border-radius: 14px; overflow: hidden; margin-bottom: 16px;">
        <tr>
          <td colspan="2" style="background-color: ${THEME.cream}; padding: 10px 14px; border-bottom: 1px solid ${THEME.borderSoft}; font-size: 10.5px; font-weight: 700; color: ${THEME.plum}; text-transform: uppercase; letter-spacing: 0.14em;">
            Tailoring &amp; Measurement Details
          </td>
        </tr>
        ${renderInfoRows(tailoringRows)}
      </table>

      ${
        safeNotes
          ? `<div style="background-color: ${THEME.cream}; border: 1px solid ${THEME.gold}; border-left: 4px solid ${THEME.plum}; border-radius: 12px; padding: 14px 16px;">
              <p style="margin: 0 0 4px 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: ${THEME.plum};">Special Notes</p>
              <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: ${THEME.text};">${safeNotes}</p>
            </div>`
          : ''
      }
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: sanitizeHeader(`✂️ [New Stitching Request ${params.orderNumber}] ${params.customerName} — ${params.categoryName}`),
    text: `New Website Stitching Request #${params.orderNumber} (Pending Approval)\nCustomer: ${params.customerName} (${params.customerPhone})\nService: ${params.categoryName}\nMeasurements: ${params.measurementSummary}\nSpecs: ${params.specifications}\nCharge: ₹${params.stitchingCharge}`,
    html: adminHtml,
  });
}
