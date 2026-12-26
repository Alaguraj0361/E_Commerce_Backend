import { sendEmail } from '../config/mail.js';
import { ENV } from '../config/env.js';
import { escapeHtml, sanitizeHeader } from '../middleware/sanitize.js';

const BRAND_NAME = 'NALMARA FASHION';
const STORE_ADDRESS = 'Q4R8+3FC, 3rd Mile, Near Bus Stop, Thoothukudi, Tamil Nadu, 628008';
const STORE_PHONE = '+91 78712 07631';
const STORE_STITCHING_PHONE = '+91 63831 63609';
const STORE_EMAIL = 'nalmarafashion@gmail.com';
const rawSiteUrl = (ENV.FRONTEND_URL || 'https://www.nalmarafashion.com').replace(/\/$/, '');
const SITE_URL = rawSiteUrl === 'https://nalmarafashion.com' ? 'https://www.nalmarafashion.com' : rawSiteUrl;
const ADMIN_SITE_URL = (ENV.ADMIN_URL || 'https://admin.nalmarafashion.com').replace(/\/$/, '');

// Reusable Pretty Royal Purple & Champagne Gold Boutique Email Shell
export function getEmailShell(title: string, bodyContent: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F6EFFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #240A3A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #F6EFFC; padding: 28px 12px;">
    <tr>
      <td align="center">
        <!-- Main Couture Card Container (600px Max) -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #FFFFFF; border: 1.5px solid #DFB24D; border-radius: 20px; overflow: hidden; box-shadow: 0 14px 36px rgba(76, 29, 149, 0.14);">
          
          <!-- Pretty Royal Purple & Gold Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #2E0752 0%, #6B21A8 50%, #4A0238 100%); padding: 34px 24px 28px 24px; text-align: center; border-bottom: 2.5px solid #DFB24D;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <span style="display: inline-block; padding: 5px 16px; border-radius: 999px; background: rgba(255,255,255,0.12); border: 1px solid #F4D58D; color: #FFF3D1; font-size: 10px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase;">
                      ✦ THOOTHUKUDI ROYAL BOUTIQUE ✦
                    </span>
                    <h1 style="margin: 14px 0 4px 0; color: #FFFFFF; font-size: 27px; font-family: 'Georgia', serif; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
                      NALMARA
                    </h1>
                    <p style="margin: 0 0 10px 0; color: #F4D58D; font-size: 10.5px; font-weight: 700; letter-spacing: 0.34em; text-transform: uppercase;">
                      &mdash;&nbsp; FASHION &nbsp;&mdash;
                    </p>
                    <p style="margin: 0; color: #E9D5FF; font-size: 11.5px; letter-spacing: 0.08em;">
                      Curated Silk Sarees &bull; Girls Party Gowns &bull; Bespoke Stitching
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Email Body Content -->
          <tr>
            <td style="padding: 32px 28px; background-color: #FFFFFF;">
              ${bodyContent}
            </td>
          </tr>

          <!-- Pretty Royal Purple Footer -->
          <tr>
            <td style="background: linear-gradient(180deg, #3B0764 0%, #22043B 100%); padding: 26px 24px; text-align: center; border-top: 2px solid #DFB24D; color: #F4D58D;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.65; color: #F3E8FF;">
                    <p style="margin: 0 0 6px 0; font-weight: 700; color: #F4D58D; font-size: 13px; text-transform: uppercase; letter-spacing: 0.12em;">
                      ${BRAND_NAME} &bull; Your Design, Our Craft
                    </p>
                    <p style="margin: 0 0 8px 0; color: #E9D5FF; font-size: 11.5px;">
                      📍 ${STORE_ADDRESS}
                    </p>
                    <p style="margin: 0 0 12px 0; color: #E9D5FF; font-size: 11.5px;">
                      📞 Orders: <a href="tel:${STORE_PHONE}" style="color: #FFF3D1; text-decoration: none; font-weight: 600;">${STORE_PHONE}</a>
                      &nbsp;|&nbsp;
                      ✂️ Stitching: <a href="tel:${STORE_STITCHING_PHONE}" style="color: #FFF3D1; text-decoration: none; font-weight: 600;">${STORE_STITCHING_PHONE}</a>
                      <br/>
                      ✉️ <a href="mailto:${STORE_EMAIL}" style="color: #FFF3D1; text-decoration: none;">${STORE_EMAIL}</a>
                      &nbsp;|&nbsp;
                      🌐 <a href="${SITE_URL}" style="color: #FFF3D1; text-decoration: none;">www.nalmarafashion.com</a>
                    </p>
                    <p style="margin: 0; font-size: 10.5px; color: #C4B5FD;">
                      © ${new Date().getFullYear()} ${BRAND_NAME}. All rights reserved.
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
  const shopUrl = `${SITE_URL}/shop`;
  const accountUrl = `${SITE_URL}/account`;

  const html = getEmailShell(
    'Welcome to NALMARA FASHION',
    `
      <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #760159; margin-top: 0; margin-bottom: 12px;">
        Vanakkam &amp; Welcome, ${customerName}! 🌸
      </h2>
      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 16px;">
        Thank you for joining the <strong>NALMARA FASHION</strong> family. We are delighted to welcome you to our curated sanctuary of authentic handwoven Kanchipuram silks, festive drapes, designer blouses, and custom tailoring.
      </p>

      <!-- Highlight Box -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF3E6; border: 1px solid #D4AF37; border-radius: 12px; margin: 20px 0; padding: 18px;">
        <tr>
          <td>
            <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: bold; color: #760159;">
              ✦ WHAT AWAITS YOU AT NALMARA
            </p>
            <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #5C4934; line-height: 1.7;">
              <li><strong>Pure Zari Sarees:</strong> Kanchivaram, Semi-Kanchivaram &amp; Chettinad Cottons.</li>
              <li><strong>Bespoke Stitching:</strong> Master Aari bridal embroidery &amp; custom-fit blouse tailoring.</li>
              <li><strong>Fast Tamil Nadu Delivery:</strong> Dispatched from our Thoothukudi boutique in 24–48 hours.</li>
              <li><strong>WhatsApp Concierge:</strong> Live HD saree drape photos and custom sizing assistance.</li>
            </ul>
          </td>
        </tr>
      </table>

      <!-- Member Details -->
      <p style="font-size: 13px; color: #6E5A44; line-height: 1.5; margin-bottom: 24px;">
        Your registered email: <strong style="color: #23120B;">${user.email}</strong><br>
        You can track orders, save dream sarees to your wishlist, and manage delivery addresses in your account dashboard.
      </p>

      <!-- Action Button -->
      <div style="text-align: center; margin: 30px 0 10px 0;">
        <a href="${shopUrl}" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 14px 32px; border-radius: 50px; border: 1px solid #D4AF37; box-shadow: 0 4px 15px rgba(118, 1, 89, 0.3);">
          Explore Handpicked Collections →
        </a>
      </div>
    `
  );

  const text = `Vanakkam & Welcome to NALMARA FASHION, ${customerName}!\n\nThank you for creating an account with us. Your registered email is: ${user.email}.\n\nExplore our handpicked Kanchipuram silk sarees, bespoke stitching atelier, and festive couture at: ${shopUrl}\n\nStore Address: ${STORE_ADDRESS}\nWhatsApp Assistance: ${STORE_PHONE}`;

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
  const customerName = user.firstName || 'Valued Patron';
  const timestamp = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const resetUrl = `${SITE_URL}/forgot-password`;

  const html = getEmailShell(
    'Password Updated - NALMARA FASHION',
    `
      <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #760159; margin-top: 0; margin-bottom: 12px;">
        Security Notice: Password Updated
      </h2>
      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 16px;">
        Hello ${customerName},
      </p>
      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 16px;">
        Your <strong>NALMARA FASHION</strong> account password was successfully updated on <strong>${timestamp} (IST)</strong>.
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF0F5; border-left: 4px solid #760159; border-radius: 4px; margin: 20px 0; padding: 14px 18px;">
        <tr>
          <td style="font-size: 13px; color: #450035; line-height: 1.5;">
            <strong>Did you make this change?</strong><br>
            If you changed your password, you can safely disregard this confirmation email.
          </td>
        </tr>
      </table>

      <p style="font-size: 13px; line-height: 1.6; color: #8C1C13; margin-bottom: 24px;">
        ⚠️ <strong>If you did not perform this action</strong>, someone else may have gained access to your account. Please reset your password immediately and contact our concierge support:
      </p>

      <div style="text-align: center; margin: 24px 0;">
        <a href="${resetUrl}" style="display: inline-block; background-color: #760159; color: #FFFDF9; text-decoration: none; font-size: 12px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 28px; border-radius: 50px; border: 1px solid #D4AF37;">
          Secure My Account Immediately →
        </a>
      </div>
    `
  );

  const text = `Hello ${customerName},\n\nYour NALMARA FASHION account password was changed on ${timestamp} (IST).\n\nIf you did this, no further action is needed.\nIf you did NOT authorize this change, please reset your password immediately at: ${resetUrl}\n\nSupport: ${STORE_EMAIL} | ${STORE_PHONE}`;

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
  const customerName = user.firstName || 'Valued Patron';

  const html = getEmailShell(
    'Password Reset Request - NALMARA FASHION',
    `
      <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #760159; margin-top: 0; margin-bottom: 12px;">
        Password Reset Request
      </h2>
      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 16px;">
        Hello ${customerName},
      </p>
      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 20px;">
        We received a request to reset the password associated with your NALMARA FASHION account (<strong>${user.email}</strong>). Click the golden button below to choose a new password:
      </p>

      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 14px 32px; border-radius: 50px; border: 1px solid #D4AF37; box-shadow: 0 4px 15px rgba(118, 1, 89, 0.3);">
          Reset My Password →
        </a>
      </div>

      <p style="font-size: 12px; line-height: 1.6; color: #7A6651; margin-top: 20px;">
        Or copy and paste this link into your browser:<br>
        <a href="${resetUrl}" style="color: #760159; word-break: break-all;">${resetUrl}</a>
      </p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF3E6; border: 1px solid #D4AF37; border-radius: 8px; margin: 24px 0 0 0; padding: 14px;">
        <tr>
          <td style="font-size: 12px; color: #5C4934; line-height: 1.5;">
            ⏳ <strong>Security Note:</strong> This link is single-use and will automatically expire in <strong>1 hour</strong>. If you did not request this reset, your account remains secure and no action is required.
          </td>
        </tr>
      </table>
    `
  );

  const text = `Hello ${customerName},\n\nYou requested a password reset for your NALMARA FASHION account.\n\nClick the link below to set a new password:\n${resetUrl}\n\nThis link will expire in 1 hour.\nIf you did not make this request, you can safely ignore this email.`;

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
  const recipient = customerEmail || order.shippingAddress?.email || order.user?.email;
  if (!recipient) {
    console.warn('[Mail Service] Cannot send Order Placed email: No recipient email found for order', order.orderNumber);
    return;
  }

  const customerName = order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron';
  const trackUrl = `${SITE_URL}/track-order?id=${order.orderNumber}`;
  const paymentMethodLabel = order.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : order.paymentMethod?.toUpperCase() || 'Prepaid Online';

  // Build items rows
  const itemsHtml = (order.items || [])
    .map(
      (item: any) => `
        <tr>
          <td style="padding: 12px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; color: #23120B;">
            <strong>${item.name}</strong>
            ${item.sku ? `<br><span style="font-size: 10.5px; color: #7A6651;">SKU: ${item.sku}</span>` : ''}
          </td>
          <td align="center" style="padding: 12px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; color: #5C4934;">
            ${item.quantity}
          </td>
          <td align="right" style="padding: 12px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; font-weight: bold; color: #760159;">
            ₹${Number(item.price * item.quantity).toLocaleString('en-IN')}
          </td>
        </tr>
      `
    )
    .join('');

  const shippingAddr = order.shippingAddress;
  const addressStr = shippingAddr
    ? `${shippingAddr.addressLine1}${shippingAddr.addressLine2 ? ', ' + shippingAddr.addressLine2 : ''}, ${shippingAddr.city}, ${shippingAddr.state} - ${shippingAddr.postalCode}. Phone: ${shippingAddr.phone}`
    : 'Provided at checkout';

  const html = getEmailShell(
    `Order Confirmed: #${order.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FAF0F5; border: 1.5px solid #760159; color: #760159; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          ✓ Order Confirmed &amp; Dispatched Soon
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #280619; margin: 12px 0 4px 0;">
          Thank You For Your Order, ${customerName}!
        </h2>
        <p style="margin: 0; font-size: 13px; color: #6E5A44;">
          Order Reference: <strong style="color: #760159; font-family: monospace; font-size: 14px;">#${order.orderNumber}</strong>
        </p>
      </div>

      <p style="font-size: 13.5px; line-height: 1.6; color: #4A3B2C; margin-bottom: 20px;">
        We have received your order at our <strong>Thoothukudi boutique</strong>. Our master weavers and quality inspectors are carefully packaging your parcel for express doorstep delivery.
      </p>

      <!-- Order Summary Table -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 16px 0; border: 1px solid #D4AF37; border-radius: 10px; overflow: hidden;">
        <thead>
          <tr style="background-color: #760159; color: #FFE59E;">
            <th align="left" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em;">Item</th>
            <th align="center" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em;">Qty</th>
            <th align="right" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" align="right" style="padding: 8px 12px 4px 8px; font-size: 12px; color: #5C4934;">Subtotal:</td>
            <td align="right" style="padding: 8px 12px 4px 8px; font-size: 12px; color: #23120B;">₹${Number(order.subtotal || order.total).toLocaleString('en-IN')}</td>
          </tr>
          ${
            order.discount > 0
              ? `<tr>
                  <td colspan="2" align="right" style="padding: 4px 12px; font-size: 12px; color: #166534;">Coupon Discount (${order.couponCode || 'APPLIED'}):</td>
                  <td align="right" style="padding: 4px 12px; font-size: 12px; color: #166534;">-₹${Number(order.discount).toLocaleString('en-IN')}</td>
                </tr>`
              : ''
          }
          <tr>
            <td colspan="2" align="right" style="padding: 4px 12px; font-size: 12px; color: #5C4934;">Shipping Fee:</td>
            <td align="right" style="padding: 4px 12px; font-size: 12px; color: #23120B;">
              ${order.shippingFee === 0 || !order.shippingFee ? '<span style="color: #166534; font-weight: bold;">FREE</span>' : '₹' + Number(order.shippingFee).toLocaleString('en-IN')}
            </td>
          </tr>
          <tr style="background-color: #FAF3E6;">
            <td colspan="2" align="right" style="padding: 12px; font-size: 14px; font-weight: bold; color: #760159; border-top: 1.5px solid #D4AF37;">Grand Total:</td>
            <td align="right" style="padding: 12px; font-size: 16px; font-weight: 900; color: #760159; border-top: 1.5px solid #D4AF37;">₹${Number(order.total).toLocaleString('en-IN')}</td>
          </tr>
        </tfoot>
      </table>

      <!-- Delivery & Payment Meta Cards -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top: 20px;">
        <tr>
          <td width="50%" valign="top" style="background-color: #FAF7F2; padding: 14px; border-radius: 8px; border: 1px solid #EAE1D1;">
            <strong style="color: #760159; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; display: block; margin-bottom: 6px;">
              📍 Delivery Address:
            </strong>
            <span style="font-size: 12px; color: #4A3B2C; line-height: 1.5;">${addressStr}</span>
          </td>
          <td width="6%"></td>
          <td width="44%" valign="top" style="background-color: #FAF7F2; padding: 14px; border-radius: 8px; border: 1px solid #EAE1D1;">
            <strong style="color: #760159; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; display: block; margin-bottom: 6px;">
              💳 Payment Method:
            </strong>
            <span style="font-size: 12px; color: #4A3B2C; line-height: 1.5;">${paymentMethodLabel}</span>
          </td>
        </tr>
      </table>

      <!-- Track Button -->
      <div style="text-align: center; margin: 32px 0 10px 0;">
        <a href="${trackUrl}" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 14px 34px; border-radius: 50px; border: 1px solid #D4AF37; box-shadow: 0 4px 15px rgba(118, 1, 89, 0.3);">
          Track Your Live Delivery →
        </a>
      </div>
    `
  );

  const text = `Thank you for your order, ${customerName}!\n\nOrder Number: #${order.orderNumber}\nTotal Amount: ₹${Number(order.total).toLocaleString('en-IN')}\nPayment: ${paymentMethodLabel}\n\nTrack your parcel anytime at: ${trackUrl}\n\nStore Address: ${STORE_ADDRESS}\nWhatsApp Support: ${STORE_PHONE}`;

  await sendEmail({
    to: recipient,
    subject: `Order Confirmed: #${order.orderNumber} • NALMARA FASHION`,
    text,
    html,
  });

  // Also alert Admin immediately
  sendAdminOrderPlacedNotification(order).catch((err) => {
    console.error('[Mail Service] Failed to send admin order alert:', err);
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

  const customerName = order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron';
  const trackUrl = `${SITE_URL}/track-order?id=${order.orderNumber}`;
  const effectiveTracking = trackingNumber || order.trackingNumber;

  // Status-specific badges & descriptions
  let statusBadgeColor = '#760159';
  let statusBadgeBg = '#FAF0F5';
  let statusHeading = `Your Order #${order.orderNumber} has been updated to: ${newStatus}`;
  let statusMessage = note || `Your order status has been updated to ${newStatus}.`;

  switch (newStatus) {
    case 'Processing':
      statusHeading = `Your Order #${order.orderNumber} is Being Handcrafted &amp; Prepared`;
      statusMessage = note || 'Our artisans and store team in Thoothukudi are carefully preparing, steaming, and quality inspecting your saree and outfits.';
      break;
    case 'Packed':
      statusHeading = `Your Parcel is Safely Packed &amp; Ready for Courier Handover`;
      statusMessage = note || 'Your items have been safely packed in our signature moisture-proof royal packaging with quality seals intact.';
      break;
    case 'Shipped':
      statusBadgeColor = '#166534';
      statusBadgeBg = '#F0FDF4';
      statusHeading = `Your Order #${order.orderNumber} is On the Way! 🚚`;
      statusMessage = note || 'Your parcel has been handed over to our courier partner and is traveling to your delivery address.';
      break;
    case 'Delivered':
      statusBadgeColor = '#15803D';
      statusBadgeBg = '#DCFCE7';
      statusHeading = `Your Parcel Has Been Delivered! 🌸`;
      statusMessage = note || 'Your NALMARA FASHION parcel has been successfully delivered. We hope you adore your new attire!';
      break;
    case 'Cancelled':
      statusBadgeColor = '#991B1B';
      statusBadgeBg = '#FEF2F2';
      statusHeading = `Order #${order.orderNumber} Cancellation Notice`;
      statusMessage = note || 'This order has been cancelled. If any online payment was made, your refund will be processed back to your original source.';
      break;
  }

  const html = getEmailShell(
    `Order Update: #${order.orderNumber} is ${newStatus}`,
    `
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: ${statusBadgeBg}; border: 1.5px solid ${statusBadgeColor}; color: ${statusBadgeColor}; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          ● Current Status: ${newStatus}
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #280619; margin: 14px 0 6px 0;">
          ${statusHeading}
        </h2>
        <p style="margin: 0; font-size: 13px; color: #6E5A44;">
          Order Reference: <strong style="color: #760159; font-family: monospace; font-size: 14px;">#${order.orderNumber}</strong>
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.6; color: #4A3B2C; margin-bottom: 20px;">
        Dear ${customerName},<br><br>
        ${statusMessage}
      </p>

      ${
        effectiveTracking
          ? `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF3E6; border: 1.5px solid #D4AF37; border-radius: 12px; margin: 20px 0; padding: 18px; text-align: center;">
              <tr>
                <td>
                  <p style="margin: 0 0 4px 0; font-size: 11px; font-weight: bold; color: #760159; text-transform: uppercase; letter-spacing: 0.15em;">
                    📦 Courier Tracking Reference
                  </p>
                  <p style="margin: 0 0 6px 0; font-family: monospace; font-size: 16px; font-weight: bold; color: #23120B; letter-spacing: 0.08em;">
                    ${effectiveTracking}
                  </p>
                  <p style="margin: 0; font-size: 11px; color: #6E5A44;">
                    Dispatched from Thoothukudi via Express Partner
                  </p>
                </td>
              </tr>
            </table>
          `
          : ''
      }

      <div style="text-align: center; margin: 32px 0 10px 0;">
        <a href="${trackUrl}" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 14px 34px; border-radius: 50px; border: 1px solid #D4AF37; box-shadow: 0 4px 15px rgba(118, 1, 89, 0.3);">
          View Live Tracking →
        </a>
      </div>
    `
  );

  const text = `Order Update for #${order.orderNumber}:\n\nStatus: ${newStatus}\n${statusMessage}\n${effectiveTracking ? `Tracking Number: ${effectiveTracking}\n` : ''}\nTrack online at: ${trackUrl}\n\nStore Address: ${STORE_ADDRESS}\nSupport Phone / WhatsApp: ${STORE_PHONE}`;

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
  const adminEmail = ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com';
  const customerName = order.shippingAddress?.fullName || order.user?.firstName || 'Valued Patron';
  const customerPhone = order.shippingAddress?.phone || order.user?.phone || 'Not provided';
  const customerEmail = order.shippingAddress?.email || order.user?.email || 'Not provided';
  const paymentMethodLabel = order.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : order.paymentMethod?.toUpperCase() || 'Prepaid Online';

  const itemsHtml = (order.items || [])
    .map(
      (item: any) => `
        <tr>
          <td style="padding: 10px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; color: #23120B;">
            <strong>${item.name}</strong>
            ${item.sku ? `<br><span style="font-size: 10.5px; color: #7A6651;">SKU: ${item.sku}</span>` : ''}
          </td>
          <td align="center" style="padding: 10px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; color: #5C4934;">
            ${item.quantity}
          </td>
          <td align="right" style="padding: 10px 8px; border-bottom: 1px solid #EAE1D1; font-size: 13px; font-weight: bold; color: #760159;">
            ₹${Number(item.price * item.quantity).toLocaleString('en-IN')}
          </td>
        </tr>
      `
    )
    .join('');

  const shippingAddr = order.shippingAddress;
  const addressStr = shippingAddr
    ? `${shippingAddr.fullName}, ${shippingAddr.addressLine1}${shippingAddr.addressLine2 ? ', ' + shippingAddr.addressLine2 : ''}, ${shippingAddr.city}, ${shippingAddr.state} - ${shippingAddr.postalCode}. Phone: ${shippingAddr.phone}`
    : 'Provided at checkout';

  const adminOrdersUrl = `${ADMIN_SITE_URL}/orders`;

  const html = getEmailShell(
    `🚨 NEW ORDER RECEIVED: #${order.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FEF2F2; border: 1.5px solid #DC2626; color: #DC2626; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          🚨 Action Required: New Order Placed
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #280619; margin: 12px 0 4px 0;">
          Order #${order.orderNumber} Received!
        </h2>
        <p style="margin: 0; font-size: 14px; color: #166534; font-weight: bold;">
          Total Amount: ₹${Number(order.total).toLocaleString('en-IN')} (${paymentMethodLabel})
        </p>
      </div>

      <!-- Customer Summary Box -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF7F2; border: 1px solid #D4AF37; border-radius: 10px; margin-bottom: 16px; padding: 14px;">
        <tr>
          <td>
            <p style="margin: 0 0 6px 0; font-size: 12px; color: #5C4934;">
              <strong>Customer:</strong> ${customerName} &bull; <a href="mailto:${customerEmail}" style="color: #760159;">${customerEmail}</a> &bull; 📞 ${customerPhone}
            </p>
            <p style="margin: 0; font-size: 12px; color: #5C4934;">
              <strong>Delivery Address:</strong> ${addressStr}
            </p>
          </td>
        </tr>
      </table>

      <!-- Order Items -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 16px 0; border: 1px solid #D4AF37; border-radius: 10px; overflow: hidden;">
        <thead>
          <tr style="background-color: #760159; color: #FFE59E;">
            <th align="left" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase;">Item</th>
            <th align="center" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase;">Qty</th>
            <th align="right" style="padding: 10px 8px; font-size: 11px; text-transform: uppercase;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="text-align: center; margin: 24px 0 10px 0;">
        <a href="${adminOrdersUrl}" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 30px; border-radius: 50px; border: 1px solid #D4AF37;">
          Open Admin Orders Command Center →
        </a>
      </div>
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
  const adminEmail = ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com';
  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'New Patron';

  const html = getEmailShell(
    `✨ New Customer Registration: ${fullName}`,
    `
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FAF0F5; border: 1.5px solid #760159; color: #760159; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          ✨ New Patron Registered
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #280619; margin: 12px 0 4px 0;">
          ${fullName} Joined Nalmara Fashion!
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF7F2; border: 1px solid #D4AF37; border-radius: 10px; padding: 18px;">
        <tr>
          <td>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Full Name:</strong> ${fullName}
            </p>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Email:</strong> <a href="mailto:${user.email}" style="color: #760159;">${user.email}</a>
            </p>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Phone:</strong> ${user.phone || 'Not provided'}
            </p>
            <p style="margin: 0; font-size: 13px; color: #23120B;">
              <strong>Registered On:</strong> ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            </p>
          </td>
        </tr>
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
  const adminEmail = ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com';
  const reviewerName = user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Patron';

  const html = getEmailShell(
    `⭐ New Product Review: ${review.rating} Stars`,
    `
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FFFBEB; border: 1.5px solid #F59E0B; color: #B45309; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          ★ ${review.rating} / 5 Stars Review
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #280619; margin: 12px 0 4px 0;">
          New Feedback for ${product?.name || 'Handloom Collection'}
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF7F2; border: 1px solid #D4AF37; border-radius: 10px; padding: 18px;">
        <tr>
          <td>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Product:</strong> ${product?.name || 'Product'} (SKU: ${product?.sku || 'N/A'})
            </p>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Reviewer:</strong> ${reviewerName} (${user?.email || 'Verified Buyer'})
            </p>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #760159; font-weight: bold;">
              "${review.title}"
            </p>
            <p style="margin: 0; font-size: 13px; color: #4A3B2C; font-style: italic;">
              ${review.comment}
            </p>
          </td>
        </tr>
      </table>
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
  const adminEmail = ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com';

  const html = getEmailShell(
    `💌 New Newsletter Subscriber`,
    `
      <div style="text-align: center; margin-bottom: 20px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FAF0F5; border: 1.5px solid #760159; color: #760159; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
          💌 VIP Club Newsletter Subscriber
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 20px; color: #280619; margin: 12px 0 4px 0;">
          New Subscriber Added!
        </h2>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF7F2; border: 1px solid #D4AF37; border-radius: 10px; padding: 18px;">
        <tr>
          <td>
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #23120B;">
              <strong>Email:</strong> <a href="mailto:${subscriberEmail}" style="color: #760159;">${subscriberEmail}</a>
            </p>
            <p style="margin: 0; font-size: 13px; color: #23120B;">
              <strong>Subscribed On:</strong> ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            </p>
          </td>
        </tr>
      </table>
    `
  );

  await sendEmail({
    to: adminEmail,
    subject: `💌 [New Newsletter Subscriber] ${subscriberEmail}`,
    text: `New subscriber joined Nalmara VIP newsletter: ${subscriberEmail}`,
    html,
  });

  // Also send VIP Welcome email to the subscriber
  try {
    const subscriberHtml = getEmailShell(
      `Welcome to Nalmara Couture Circle`,
      `
        <div style="text-align: center; margin-bottom: 20px;">
          <span style="display: inline-block; padding: 6px 18px; border-radius: 50px; background-color: #FAF0F5; border: 1.5px solid #760159; color: #760159; font-size: 11px; font-weight: bold; letter-spacing: 0.15em; text-transform: uppercase;">
            👑 Welcome to the Couture Circle
          </span>
          <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #280619; margin: 12px 0 4px 0;">
            Thank You for Subscribing!
          </h2>
          <p style="margin: 0; font-size: 13px; color: #6E5A44;">
            You are now part of our exclusive patron circle.
          </p>
        </div>

        <p style="font-size: 13.5px; line-height: 1.6; color: #4A3B2C; margin-bottom: 20px;">
          As a subscriber, you will receive private preview access to our handwoven Kanchipuram silk saree releases, bespoke festive collections, and atelier tailoring styling guides before public release.
        </p>

        <div style="text-align: center; margin: 28px 0 10px 0;">
          <a href="${SITE_URL}/shop" style="display: inline-block; background: linear-gradient(135deg, #760159 0%, #940270 100%); color: #FFE59E; text-decoration: none; font-size: 13px; font-weight: bold; letter-spacing: 0.1em; text-transform: uppercase; padding: 14px 34px; border-radius: 50px; border: 1px solid #D4AF37;">
            Explore Saree Collections →
          </a>
        </div>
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

  // 1. Pretty Admin Notification Email
  const adminHtml = getEmailShell(
    `New Contact Enquiry — ${params.name}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 999px; background-color: #F3E8FF; border: 1px solid #C084FC; color: #6B21A8; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
          💌 New Storefront Contact Enquiry
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #2E0752; margin: 12px 0 4px 0;">
          Enquiry from ${safeName}
        </h2>
        <p style="margin: 0; font-size: 13px; color: #6B4A60;">
          Category: <strong style="color: #6B21A8;">${safeType}</strong>
        </p>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF5FF; border: 1px solid #DFB24D; border-radius: 12px; margin-bottom: 18px;">
        <tr>
          <td style="padding: 16px 18px; font-size: 13.5px; line-height: 1.7; color: #240A3A;">
            <p style="margin: 0 0 6px 0;"><strong>👤 Customer Name:</strong> ${safeName}</p>
            <p style="margin: 0 0 6px 0;"><strong>✉️ Email:</strong> <a href="mailto:${safeEmail}" style="color: #6B21A8; text-decoration: none; font-weight: 600;">${safeEmail}</a></p>
            <p style="margin: 0 0 6px 0;"><strong>📞 Phone / WhatsApp:</strong> ${safePhone}</p>
            <p style="margin: 0;"><strong>🏷️ Enquiry Type:</strong> ${safeType}</p>
          </td>
        </tr>
      </table>

      <div style="background-color: #FFFDF9; border: 1px solid #E9D5FF; border-left: 4px solid #7E22CE; border-radius: 10px; padding: 16px 18px; margin-bottom: 22px;">
        <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #6B21A8;">
          Customer Message
        </p>
        <p style="margin: 0; font-size: 14px; line-height: 1.65; color: #2E1437;">
          ${safeMessage}
        </p>
      </div>

      <div style="text-align: center; margin-top: 20px;">
        <a href="mailto:${safeEmail}?subject=${encodeURIComponent(`Re: Your NALMARA FASHION Enquiry (${params.enquiryType || 'General'})`)}" style="display: inline-block; background: linear-gradient(135deg, #4C1D95 0%, #7E22CE 100%); color: #FFF3D1; text-decoration: none; font-size: 12.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 28px; border-radius: 999px; border: 1px solid #DFB24D;">
          Reply to ${safeName} →
        </a>
      </div>
    `
  );

  // 2. Pretty Customer Acknowledgment Email
  const customerHtml = getEmailShell(
    'We Received Your Enquiry — NALMARA FASHION',
    `
      <div style="text-align: center; margin-bottom: 22px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 999px; background-color: #F3E8FF; border: 1px solid #C084FC; color: #6B21A8; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
          ✦ Enquiry Confirmed
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #2E0752; margin: 12px 0 6px 0;">
          Vanakkam, ${safeName}! 🌸
        </h2>
        <p style="margin: 0; font-size: 13.5px; color: #5B3C63;">
          Thank you for contacting <strong>NALMARA FASHION</strong>.
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.7; color: #3A2242; margin-bottom: 16px;">
        Our boutique concierge team in Thoothukudi has received your enquiry regarding <strong>${safeType}</strong>. A dedicated stylist or master tailor will review your message and respond within <strong>24 business hours</strong>.
      </p>

      <div style="background-color: #FAF5FF; border: 1px solid #DFB24D; border-radius: 12px; padding: 16px 18px; margin-bottom: 22px;">
        <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #6B21A8;">
          Your Submitted Message
        </p>
        <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: #2E1437; font-style: italic;">
          &ldquo;${safeMessage}&rdquo;
        </p>
      </div>

      <div style="text-align: center; margin: 24px 0 6px 0;">
        <a href="${SITE_URL}/shop" style="display: inline-block; background: linear-gradient(135deg, #4C1D95 0%, #7E22CE 100%); color: #FFF3D1; text-decoration: none; font-size: 12.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 13px 30px; border-radius: 999px; border: 1px solid #DFB24D;">
          Explore Our Collections →
        </a>
      </div>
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
// 8. STITCHING SERVICES BOOKING EMAILS (Admin Alert + Customer Confirmation)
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

  // 1. Pretty Admin Stitching Order Email
  const adminHtml = getEmailShell(
    `New Stitching Booking #${params.orderNumber}`,
    `
      <div style="text-align: center; margin-bottom: 22px;">
        <span style="display: inline-block; padding: 6px 18px; border-radius: 999px; background-color: #F3E8FF; border: 1px solid #C084FC; color: #6B21A8; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
          ✂️ New Bespoke Stitching Booking
        </span>
        <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #2E0752; margin: 12px 0 4px 0;">
          ${safeCategory}
        </h2>
        <p style="margin: 0; font-size: 13px; color: #6B21A8; font-weight: 700;">
          Order #${safeOrderNo} &bull; Measurement ID: ${safeMeasCode}
        </p>
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF5FF; border: 1px solid #DFB24D; border-radius: 12px; margin-bottom: 16px;">
        <tr>
          <td style="padding: 16px 18px; font-size: 13.5px; line-height: 1.75; color: #240A3A;">
            <p style="margin: 0 0 4px 0;"><strong>👤 Customer:</strong> ${safeName}</p>
            <p style="margin: 0 0 4px 0;"><strong>📞 Phone / WhatsApp:</strong> ${safePhone}</p>
            ${safeEmail ? `<p style="margin: 0 0 4px 0;"><strong>✉️ Email:</strong> ${safeEmail}</p>` : ''}
            <p style="margin: 0;"><strong>📍 City / Address:</strong> ${safeAddress}</p>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FFFDF9; border: 1px solid #E9D5FF; border-radius: 12px; margin-bottom: 18px;">
        <tr>
          <td style="padding: 16px 18px; font-size: 13.5px; line-height: 1.75; color: #240A3A;">
            <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #6B21A8;">
              Tailoring &amp; Measurement Details
            </p>
            <p style="margin: 0 0 4px 0;"><strong>Service:</strong> ${safeCategory}</p>
            <p style="margin: 0 0 4px 0;"><strong>Specifications:</strong> ${safeSpecs}</p>
            <p style="margin: 0 0 4px 0;"><strong>Lining:</strong> ${safeLining}</p>
            <p style="margin: 0 0 4px 0;"><strong>Measurements:</strong> ${safeMeas}</p>
            <p style="margin: 0 0 4px 0;"><strong>Estimated Dispatch:</strong> ${safeDispatch}</p>
            <p style="margin: 0;"><strong>Estimated Stitching Charge:</strong> <strong style="color: #6B21A8;">₹${safeCharge}</strong></p>
            ${safeNotes ? `<p style="margin: 8px 0 0 0; padding-top: 8px; border-top: 1px dashed #E9D5FF;"><strong>Special Notes:</strong> ${safeNotes}</p>` : ''}
          </td>
        </tr>
      </table>

      <div style="text-align: center; margin-top: 20px;">
        <a href="${ADMIN_SITE_URL}/stitching-orders" style="display: inline-block; background: linear-gradient(135deg, #4C1D95 0%, #7E22CE 100%); color: #FFF3D1; text-decoration: none; font-size: 12.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 28px; border-radius: 999px; border: 1px solid #DFB24D;">
          Open Stitching Orders in Admin →
        </a>
      </div>
    `
  );

  const tasks: Promise<void>[] = [
    sendEmail({
      to: adminEmail,
      subject: sanitizeHeader(`✂️ [New Stitching Booking ${params.orderNumber}] ${params.customerName} — ${params.categoryName}`),
      text: `New Stitching Booking #${params.orderNumber}\nCustomer: ${params.customerName} (${params.customerPhone})\nService: ${params.categoryName}\nMeasurements: ${params.measurementSummary}\nSpecs: ${params.specifications}\nCharge: ₹${params.stitchingCharge}`,
      html: adminHtml,
    }),
  ];

  // 2. Pretty Customer Confirmation Email (if customer provided email)
  if (params.customerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.customerEmail)) {
    const customerHtml = getEmailShell(
      `Stitching Booking Confirmed #${params.orderNumber}`,
      `
        <div style="text-align: center; margin-bottom: 22px;">
          <span style="display: inline-block; padding: 6px 18px; border-radius: 999px; background-color: #ECFDF5; border: 1px solid #6EE7B7; color: #065F46; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;">
            ✓ Bespoke Stitching Request Confirmed
          </span>
          <h2 style="font-family: 'Georgia', serif; font-size: 22px; color: #2E0752; margin: 12px 0 4px 0;">
            Thank You, ${safeName}! ✂️
          </h2>
          <p style="margin: 0; font-size: 13px; color: #6B21A8; font-weight: 700;">
            Booking ID: #${safeOrderNo} &bull; Measurement Code: ${safeMeasCode}
          </p>
        </div>

        <p style="font-size: 14px; line-height: 1.7; color: #3A2242; margin-bottom: 18px;">
          Our master tailors at <strong>NALMARA FASHION, Thoothukudi</strong> have received your custom stitching request for <strong>${safeCategory}</strong>. We will contact you shortly on <strong>${safePhone}</strong> to confirm fabric &amp; fitting details.
        </p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FAF5FF; border: 1px solid #DFB24D; border-radius: 12px; margin-bottom: 20px;">
          <tr>
            <td style="padding: 16px 18px; font-size: 13.5px; line-height: 1.75; color: #240A3A;">
              <p style="margin: 0 0 4px 0;"><strong>Service:</strong> ${safeCategory}</p>
              <p style="margin: 0 0 4px 0;"><strong>Specifications:</strong> ${safeSpecs}</p>
              <p style="margin: 0 0 4px 0;"><strong>Measurements:</strong> ${safeMeas}</p>
              <p style="margin: 0 0 4px 0;"><strong>Estimated Dispatch:</strong> ${safeDispatch}</p>
              <p style="margin: 0;"><strong>Estimated Charge:</strong> <strong style="color: #6B21A8;">₹${safeCharge}</strong></p>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-top: 20px;">
          <a href="${SITE_URL}/stitching-services" style="display: inline-block; background: linear-gradient(135deg, #4C1D95 0%, #7E22CE 100%); color: #FFF3D1; text-decoration: none; font-size: 12.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 13px 30px; border-radius: 999px; border: 1px solid #DFB24D;">
            View Stitching Services →
          </a>
        </div>
      `
    );

    tasks.push(
      sendEmail({
        to: params.customerEmail,
        subject: sanitizeHeader(`✂️ Stitching Booking Confirmed (#${params.orderNumber}) — NALMARA FASHION`),
        text: `Thank you ${params.customerName}! Your stitching booking #${params.orderNumber} for ${params.categoryName} has been received. Estimated dispatch: ${params.estimatedDispatchDate}. Stitching Desk: ${STORE_STITCHING_PHONE}`,
        html: customerHtml,
      })
    );
  }

  await Promise.allSettled(tasks);
}
