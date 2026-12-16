import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { map } from 'rxjs/operators';
import { SharedModule } from '../../shared.module';

export type LegalDocType = 'terms' | 'privacy' | 'refunds';

interface LegalSection {
  heading: string;
  paragraphs: string[];
}

interface LegalDocumentContent {
  title: string;
  eyebrow: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

const LEGAL_DOCS: Record<LegalDocType, LegalDocumentContent> = {
  terms: {
    eyebrow: 'LIFTTROVE LEGAL • TERMS & CONDITIONS',
    title: 'Terms & Conditions',
    updated: 'Last updated: December 14, 2026',
    intro:
      'By accessing or using LiftTrove (Web or Android), you agree to these Terms & Conditions. Please read them carefully before creating an account or purchasing LiftTrove Pro.',
    sections: [
      {
        heading: '1. Accounts & Community Guidelines',
        paragraphs: [
          'You are responsible for keeping your account credentials secure and for any content you publish, including workout programs, titles, descriptions, profile names, and avatars.',
          'Harassment, hate speech, sexually explicit media, impersonation, spam links, or attempts to abuse AI Coach quotas or reporting tools are prohibited and may result in content removal, feature locks, or account suspension.',
        ],
      },
      {
        heading: '2. LiftTrove Pro Subscriptions & Lifetime Pro',
        paragraphs: [
          'LiftTrove offers a complimentary Free tier as well as paid LiftTrove Pro plans: Monthly Pro ($4.99/month), Annual Pro ($29.99/year), and Lifetime Pro ($59.99 one-time).',
          'Our web order process is conducted by our online reseller Paddle.com Market Limited ("Paddle"). Paddle.com is the Merchant of Record for all web orders, handling checkout, invoicing, customer service inquiries, returns, and applicable global VAT/sales taxes. Android in-app purchases are processed by Google Play via RevenueCat.',
          'Subscriptions renew automatically unless canceled prior to the next billing date. You can cancel anytime from Profile -> Account -> Cancel Subscription / Billing Portal (for Web) or via Google Play subscription settings (for Android), keeping access until the end of the paid period.',
        ],
      },
      {
        heading: '3. Health & Training Disclaimer',
        paragraphs: [
          'LiftTrove workout programs, physiological estimates (BMR/TDEE/protein guidelines), and AI Coach recommendations are provided for informational and fitness tracking purposes only and do not constitute medical advice.',
        ],
      },
      {
        heading: '4. Contact',
        paragraphs: [
          'Questions about these Terms or your account can be sent anytime through our Support page (/contact) or by emailing lifttrove@gmail.com.',
        ],
      },
    ],
  },
  privacy: {
    eyebrow: 'LIFTTROVE LEGAL • PRIVACY POLICY',
    title: 'Privacy Policy',
    updated: 'Last updated: December 14, 2026',
    intro:
      'LiftTrove respects your privacy. This policy explains what data we collect, how it is stored, and how you control or delete your information.',
    sections: [
      {
        heading: '1. Data We Collect',
        paragraphs: [
          'Account & Profile Data: Email address, username, optional display name, avatar image, bodyweight/height metrics, training preferences, and equipment selection stored securely via Supabase.',
          'Workout & App Data: Workout programs, exercise logs, personal records, bookmarks, and optional contact/support submissions.',
          'Billing Metadata: We store your subscription tier, plan status, and provider customer/subscription IDs synced from Paddle (Web) or RevenueCat (Mobile). LiftTrove never stores your raw credit card number.',
        ],
      },
      {
        heading: '2. AI Features & Advertising',
        paragraphs: [
          'When you use AI Coach or Routine Import, only the workout prompt or uploaded routine image needed to generate your plan is sent to the AI provider. Free tier users may be shown rewarded video ads or standard non-intrusive ads via supported ad networks; Pro and Lifetime members receive an ad-free experience.',
        ],
      },
      {
        heading: '3. Data Retention & Account Deletion',
        paragraphs: [
          'We do not sell your personal information. You can update your profile details or permanently delete your account and associated profile data at any time from Profile -> Account -> Delete Account & Profile.',
        ],
      },
      {
        heading: '4. Contact',
        paragraphs: [
          'For privacy requests or data questions, contact us at /contact or lifttrove@gmail.com.',
        ],
      },
    ],
  },
  refunds: {
    eyebrow: 'LIFTTROVE LEGAL • REFUND POLICY',
    title: 'Refund & Cancellation Policy',
    updated: 'Last updated: December 14, 2026',
    intro:
      'We want you to be confident trying LiftTrove Pro. Below is how cancellations and refunds work across Web and Mobile.',
    sections: [
      {
        heading: '1. Cancellations (Monthly & Annual Plans)',
        paragraphs: [
          'You may cancel your Monthly Pro or Annual Pro subscription at any time with no cancellation fees. When canceled, your Pro benefits stay active through the remainder of your current billing cycle and will not renew.',
        ],
      },
      {
        heading: '2. Web Purchases (Paddle)',
        paragraphs: [
          'Web orders are fulfilled by Paddle (our Merchant of Record). If you experience a billing issue or wish to request a refund within 14 days of purchase, contact us via /contact (including your account email or Paddle receipt ID) or reach out via your Paddle receipt link.',
        ],
      },
      {
        heading: '3. Android Purchases (Google Play)',
        paragraphs: [
          'Purchases made inside the Android app are billed directly by Google Play and follow Google Play\'s refund policy and store refund portal.',
        ],
      },
      {
        heading: '4. Revocation on Refund or Chargeback',
        paragraphs: [
          'Once a refund or chargeback is approved for a subscription or Lifetime Pro, Pro access associated with that transaction is removed automatically across both Web and Android.',
        ],
      },
    ],
  },
};

@Component({
  selector: 'app-legal',
  templateUrl: './legal.page.html',
  styleUrls: ['./legal.page.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegalPage {
  private route = inject(ActivatedRoute);

  readonly docType$ = this.route.data.pipe(
    map((d) => {
      const type = d['doc'] as LegalDocType | undefined;
      return type && LEGAL_DOCS[type] ? type : 'terms';
    })
  );

  getDoc(type: LegalDocType): LegalDocumentContent {
    return LEGAL_DOCS[type] ?? LEGAL_DOCS.terms;
  }
}
