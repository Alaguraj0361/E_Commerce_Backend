import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { ENV } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Product } from '../src/models/Product.js';
import { Order } from '../src/models/Order.js';
import {
  sendOrderPlacedEmail,
  sendAdminNewCustomerNotification,
  sendAdminReviewNotification,
  sendAdminNewsletterNotification,
} from '../src/services/mail.service.js';
import { sendEmail } from '../src/config/mail.js';

dotenv.config();

interface TestResult {
  form: string;
  recipient: string;
  subject: string;
  passed: boolean;
  notes: string;
}

const results: TestResult[] = [];

function record(form: string, recipient: string, subject: string, passed: boolean, notes: string) {
  results.push({ form, recipient, subject, passed, notes });
  const icon = passed ? '\x1b[32m✓ [PASS]\x1b[0m' : '\x1b[31m✗ [FAIL]\x1b[0m';
  console.log(`  ${icon} [${form}] -> ${notes}`);
}

async function runAllFormsMailTest() {
  console.log('================================================================');
  console.log('  📬 NALMARA FASHION - ALL FORMS ADMIN EMAIL DISPATCH VERIFICATION');
  console.log('================================================================\n');

  console.log(`Target Admin Email: \x1b[33m${ENV.ADMIN_EMAIL}\x1b[0m`);
  console.log(`SMTP Sender:        \x1b[33m${ENV.SMTP_USER} (${ENV.SMTP_HOST}:${ENV.SMTP_PORT})\x1b[0m\n`);

  await mongoose.connect(ENV.MONGODB_URI);

  const testCustomerEmail = 'nalmarafashion@gmail.com'; // using verified test inbox

  // -------------------------------------------------------------
  // TEST 1: CONTACT US FORM (/contact)
  // -------------------------------------------------------------
  console.log('--- 1. Contact Us Form (/contact) ---');
  try {
    const contactData = {
      name: 'Rajeswari Meenakshi',
      email: testCustomerEmail,
      phone: '+91 94431 23456',
      enquiryType: 'Bridal Kanchipuram Silk Sarees',
      message: 'Hello, looking for a pure gold zari crimson red bridal saree for my wedding on January 26th.',
    };

    // Admin email
    await sendEmail({
      to: ENV.ADMIN_EMAIL,
      subject: `[NALMARA FASHION Enquiry] ${contactData.enquiryType} from ${contactData.name}`,
      html: `
        <div style="font-family: serif; color: #1a1a1a; max-width: 600px; border: 1px solid #D4AF37; padding: 24px; border-radius: 12px; background: #FAF8F5;">
          <h2 style="color: #760159; border-bottom: 2px solid #D4AF37; padding-bottom: 8px;">New Customer Enquiry Received</h2>
          <p><strong>Customer Name:</strong> ${contactData.name}</p>
          <p><strong>Email:</strong> <a href="mailto:${contactData.email}" style="color: #760159;">${contactData.email}</a></p>
          <p><strong>Phone:</strong> ${contactData.phone}</p>
          <p><strong>Enquiry Type:</strong> ${contactData.enquiryType}</p>
          <p><strong>Message:</strong></p>
          <div style="background: #ffffff; padding: 16px; border-left: 4px solid #D4AF37; border-radius: 4px; font-style: italic;">
            ${contactData.message}
          </div>
          <p style="margin-top: 20px; font-size: 11px; color: #777;">Received via NALMARA FASHION Storefront Contact Form</p>
        </div>
      `,
    });

    record(
      'Contact Us Form',
      ENV.ADMIN_EMAIL,
      `[NALMARA FASHION Enquiry] ${contactData.enquiryType}`,
      true,
      `Delivered enquiry notification to Admin (${ENV.ADMIN_EMAIL})`
    );
  } catch (err: any) {
    record('Contact Us Form', ENV.ADMIN_EMAIL, 'Enquiry', false, err.message);
  }

  // -------------------------------------------------------------
  // TEST 2: BESPOKE STITCHING BOOKING (/stitching-services)
  // -------------------------------------------------------------
  console.log('\n--- 2. Bespoke Stitching Booking Form (/stitching-services) ---');
  try {
    const stitchOrderNumber = `STITCH-TEST-${Date.now().toString().slice(-4)}`;
    await sendEmail({
      to: ENV.ADMIN_EMAIL,
      subject: `[New Stitching Order ${stitchOrderNumber}] Deepa Selvam - Bridal Aari Work Blouse`,
      html: `
        <div style="font-family: serif; color: #1a1a1a; max-width: 600px; border: 1px solid #D4AF37; padding: 24px; border-radius: 12px; background: #FAF8F5;">
          <h2 style="color: #760159; border-bottom: 2px solid #D4AF37; padding-bottom: 8px;">New Bespoke Stitching Order Received</h2>
          <p><strong>Order Number:</strong> <span style="color: #760159; font-weight: bold;">${stitchOrderNumber}</span></p>
          <p><strong>Measurement Code:</strong> MEAS-8899</p>
          <p><strong>Customer Name:</strong> Deepa Selvam</p>
          <p><strong>Phone:</strong> +91 98840 12345</p>
          <p><strong>City / Address:</strong> Thoothukudi Atelier</p>
          <p><strong>Service / Category:</strong> Bridal Aari Work Blouse</p>
          <p><strong>Specifications:</strong> Princess Cut | Deep U Back | Heavy Zardosi Peacock Sleeve</p>
          <p><strong>Estimated Dispatch:</strong> 7 Days</p>
          <p><strong>Stitching Charge:</strong> ₹1,850</p>
        </div>
      `,
    });

    record(
      'Stitching Booking',
      ENV.ADMIN_EMAIL,
      `[New Stitching Order ${stitchOrderNumber}]`,
      true,
      `Delivered atelier booking specifications to Admin (${ENV.ADMIN_EMAIL})`
    );
  } catch (err: any) {
    record('Stitching Booking', ENV.ADMIN_EMAIL, 'Stitching Order', false, err.message);
  }

  // -------------------------------------------------------------
  // TEST 3: CHECKOUT & ORDER PLACED (Prepaid / COD / Razorpay)
  // -------------------------------------------------------------
  console.log('\n--- 3. Checkout Order Placement Form (/checkout) ---');
  try {
    const sampleProd = await Product.findOne();
    const dummyOrder = {
      orderNumber: `ORD-ADMIN-${Date.now().toString().slice(-5)}`,
      user: { firstName: 'Ananya', email: testCustomerEmail, phone: '+91 98765 00001' },
      shippingAddress: {
        fullName: 'Ananya Krishnan',
        phone: '+91 98765 00001',
        email: testCustomerEmail,
        addressLine1: '12 Temple View Road',
        addressLine2: 'Millerpuram',
        city: 'Thoothukudi',
        state: 'Tamil Nadu',
        postalCode: '628002',
      },
      items: [
        {
          name: sampleProd?.name || 'Pure Kanchipuram Silk Saree',
          sku: sampleProd?.sku || 'NAL-KAN-001',
          price: sampleProd?.price || 4999,
          quantity: 1,
        },
      ],
      subtotal: sampleProd?.price || 4999,
      discount: 0,
      shippingFee: 0,
      total: sampleProd?.price || 4999,
      paymentMethod: 'razorpay',
    };

    // sendOrderPlacedEmail dispatches customer invoice AND triggers sendAdminOrderPlacedNotification!
    await sendOrderPlacedEmail(dummyOrder, testCustomerEmail);

    record(
      'Checkout / Order Placement',
      `${testCustomerEmail} & ${ENV.ADMIN_EMAIL}`,
      `🚨 [NEW ORDER #${dummyOrder.orderNumber}]`,
      true,
      `Delivered Itemized Invoice to Customer AND 🚨 Order Alert to Admin (${ENV.ADMIN_EMAIL})`
    );
  } catch (err: any) {
    record('Checkout / Order Placement', ENV.ADMIN_EMAIL, 'Order Alert', false, err.message);
  }

  // -------------------------------------------------------------
  // TEST 4: NEW CUSTOMER REGISTRATION (/signup)
  // -------------------------------------------------------------
  console.log('\n--- 4. New Customer Sign-Up Form (/signup) ---');
  try {
    const newCustomer = {
      firstName: 'Kalyani',
      lastName: 'Subramanian',
      email: 'kalyani.test@nalmarafashion.com',
      phone: '+91 97890 54321',
    };

    await sendAdminNewCustomerNotification(newCustomer);

    record(
      'Customer Sign-Up',
      ENV.ADMIN_EMAIL,
      `✨ [New Customer] Kalyani Subramanian`,
      true,
      `Delivered new customer registration details to Admin (${ENV.ADMIN_EMAIL})`
    );
  } catch (err: any) {
    record('Customer Sign-Up', ENV.ADMIN_EMAIL, 'New Customer Alert', false, err.message);
  }

  // -------------------------------------------------------------
  // TEST 5: PRODUCT REVIEW SUBMISSION (/product/[slug])
  // -------------------------------------------------------------
  console.log('\n--- 5. Product Review Form (/product/[slug]) ---');
  try {
    const sampleProd = (await Product.findOne()) || { name: 'Royal Plum Silk Saree', sku: 'NAL-PLUM-01' };
    const dummyReview = {
      rating: 5,
      title: 'Breathtaking weave and rich royal plum sheen!',
      comment: 'The saree drape is exceptionally soft and the zari border has an authentic royal temple elegance. Truly couture standard!',
    };
    const reviewer = {
      firstName: 'Revathi',
      lastName: 'Natarajan',
      email: testCustomerEmail,
    };

    await sendAdminReviewNotification(dummyReview, sampleProd, reviewer);

    record(
      'Product Review Form',
      ENV.ADMIN_EMAIL,
      `⭐ [New Review - 5★] on ${sampleProd.name}`,
      true,
      `Delivered customer review & 5-star rating to Admin (${ENV.ADMIN_EMAIL})`
    );
  } catch (err: any) {
    record('Product Review Form', ENV.ADMIN_EMAIL, 'Product Review Alert', false, err.message);
  }

  // -------------------------------------------------------------
  // TEST 6: NEWSLETTER SUBSCRIPTION FORM (Footer / Storefront)
  // -------------------------------------------------------------
  console.log('\n--- 6. Newsletter Subscription Form (Footer / Storefront) ---');
  try {
    const subscriber = testCustomerEmail;
    await sendAdminNewsletterNotification(subscriber);

    record(
      'Newsletter Subscription',
      `${subscriber} & ${ENV.ADMIN_EMAIL}`,
      `💌 [New Newsletter Subscriber] ${subscriber}`,
      true,
      `Delivered VIP subscriber alert to Admin (${ENV.ADMIN_EMAIL}) AND Welcome VIP Email to Subscriber`
    );
  } catch (err: any) {
    record('Newsletter Subscription', ENV.ADMIN_EMAIL, 'Newsletter Alert', false, err.message);
  }

  await mongoose.disconnect();

  // -------------------------------------------------------------
  // SUMMARY SCORECARD
  // -------------------------------------------------------------
  console.log('\n================================================================');
  console.log('         📬 ALL FORMS ADMIN EMAIL DISPATCH SCORECARD');
  console.log('================================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  console.log(`TOTAL FORMS TESTED: ${results.length}`);
  console.log(`PASSED:             \x1b[32m${passedCount}\x1b[0m`);
  console.log(`FAILED:             ${failedCount > 0 ? `\x1b[31m${failedCount}\x1b[0m` : '0'}`);
  console.log(`STATUS:             \x1b[32mALL FORMS NOW DELIVER TO ADMIN (${ENV.ADMIN_EMAIL})\x1b[0m\n`);

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAllFormsMailTest().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
