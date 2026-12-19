import { brand } from "@/config/brand.config";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe for alert emails. */
  headers?: Record<string, string>;
};

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Simple, accessible, mobile-friendly transactional email layout. */
function layout(opts: {
  heading: string;
  intro: string;
  items?: { title: string; detail: string; url: string }[];
  cta?: { label: string; url: string };
  outro: string;
  footer?: string;
}) {
  const { heading, intro, items = [], cta, outro, footer = "" } = opts;
  const list = items.length
    ? `<ul style="list-style:none;padding:0;margin:20px 0 0">${items
        .map(
          (i) =>
            `<li style="border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px"><a href="${escape(i.url)}" style="font-weight:600;color:${brand.colors.navy};text-decoration:none">${escape(i.title)}</a><br><span style="font-size:14px;color:#526175">${escape(i.detail)}</span></li>`,
        )
        .join("")}</ul>`
    : "";
  const button = cta
    ? `<p style="margin:28px 0"><a href="${escape(cta.url)}" style="background:${brand.colors.navy};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${escape(cta.label)}</a></p>
       <p style="font-size:13px;color:#526175">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${escape(cta.url)}</span></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7fa;font-family:Inter,Arial,sans-serif;color:#0f1b2d">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <p style="font-weight:700;font-size:18px;color:${brand.colors.navy};margin:0 0 20px">${escape(brand.name)}</p>
    <div style="background:#ffffff;border-radius:16px;padding:28px;border:1px solid #e2e8f0">
      <h1 style="font-size:20px;margin:0 0 12px;color:${brand.colors.navy}">${escape(heading)}</h1>
      <p style="line-height:1.6;margin:0">${escape(intro)}</p>
      ${list}
      ${button}
      <p style="line-height:1.6;font-size:14px;color:#526175;margin:0">${escape(outro)}</p>
    </div>
    <p style="font-size:12px;color:#8391a3;margin-top:20px">${escape(brand.name)} will never ask for your password or one-time codes.</p>
    ${footer}
  </div></body></html>`;
  const text = [
    heading,
    "",
    intro,
    ...items.map((i) => `\n- ${i.title}\n  ${i.detail}\n  ${i.url}`),
    cta ? `\n${cta.label}: ${cta.url}\n` : "",
    outro,
  ].join("\n");
  return { html, text };
}

export function verificationEmail(to: string, name: string, url: string): EmailMessage {
  return {
    to,
    subject: `Confirm your email for ${brand.name}`,
    ...layout({
      heading: `Welcome, ${name}`,
      intro: "Please confirm your email address to activate your account.",
      cta: { label: "Confirm email address", url },
      outro:
        "This link expires in 1 hour. If you didn't create an account, you can ignore this email.",
    }),
  };
}

export function resetPasswordEmail(to: string, url: string): EmailMessage {
  return {
    to,
    subject: `Reset your ${brand.name} password`,
    ...layout({
      heading: "Reset your password",
      intro: "We received a request to reset the password for your account.",
      cta: { label: "Choose a new password", url },
      outro:
        "This link expires in 1 hour. If you didn't request this, you can ignore this email. Your password won't change.",
    }),
  };
}

export function existingAccountEmail(to: string): EmailMessage {
  return {
    to,
    subject: `Someone tried to register with your email on ${brand.name}`,
    ...layout({
      heading: "You already have an account",
      intro:
        "Someone tried to create an account with this email address. If it was you, sign in instead, or reset your password if you've forgotten it.",
      outro: "If it wasn't you, no action is needed. Your account is unchanged.",
    }),
  };
}

export function deleteAccountEmail(to: string, url: string): EmailMessage {
  return {
    to,
    subject: `Confirm deleting your ${brand.name} account`,
    ...layout({
      heading: "Confirm account deletion",
      intro:
        "We received a request to permanently delete your account. Your profile and sessions will be removed. This can't be undone.",
      cta: { label: "Yes, delete my account", url },
      outro:
        "This link expires in 24 hours. If you didn't request this, ignore this email and consider changing your password.",
    }),
  };
}

export function listingLiveEmail(
  to: string,
  opts: { listingUrl: string; receiptUrl: string; title: string; amount: string; paidAt: Date },
): EmailMessage {
  const date = opts.paidAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return {
    to,
    subject: `Your listing is live: ${opts.title}`,
    ...layout({
      heading: "Payment received. Your listing is live",
      intro: `Thanks. We received your listing fee of ${opts.amount} on ${date} for ${opts.title}. People can now find your listing in search.`,
      cta: { label: "View your listing", url: opts.listingUrl },
      outro: `Your payment details are on your receipt page: ${opts.receiptUrl}. This receipt is not a tax invoice. Your listing ends automatically after the departure date.`,
    }),
  };
}

export function alertEmail(
  to: string,
  opts: {
    /** Luggage space listings (default) or parcel requests. */
    kind?: "space" | "request";
    searchName: string;
    criteria: string;
    digest: boolean;
    listings: { title: string; detail: string; url: string }[];
    moreCount: number;
    searchUrl: string;
    manageUrl: string;
    unsubscribeUrl: string;
    unsubscribeAllUrl: string;
    /** RFC 8058 one-click unsubscribe endpoint (POST). */
    oneClickUrl: string;
  },
): EmailMessage {
  const n = opts.listings.length + opts.moreCount;
  const request = opts.kind === "request";
  const noun = request
    ? n === 1
      ? "parcel request"
      : "parcel requests"
    : n === 1
      ? "listing"
      : "listings";
  const { html, text } = layout({
    heading: `${n} new ${noun} for “${opts.searchName}”`,
    intro: `${opts.digest ? "Today’s" : "New"} ${noun} matching your saved search: ${opts.criteria}.`,
    items: opts.listings,
    cta: {
      label: opts.moreCount ? `See all ${n} ${noun}` : "Open this search",
      url: opts.searchUrl,
    },
    outro: request
      ? "Contact senders through the methods on their request. Inspect everything before you agree, never carry a sealed package, and check what your airline and ticket allow."
      : "Contact travellers through the methods on their listing. Never send money in advance, and only carry what you can inspect.",
    footer: `<p style="font-size:12px;color:#8391a3">You’re getting this because you saved this search on ${escape(brand.name)}. <a href="${escape(opts.manageUrl)}" style="color:#8391a3">Manage alerts</a> · <a href="${escape(opts.unsubscribeUrl)}" style="color:#8391a3">Stop these alerts</a> · <a href="${escape(opts.unsubscribeAllUrl)}" style="color:#8391a3">Stop all alerts</a></p>`,
  });
  return {
    to,
    subject: `${n} new ${noun}: ${opts.searchName}`,
    html,
    text: `${text}

Manage alerts: ${opts.manageUrl}
Stop these alerts: ${opts.unsubscribeUrl}
Stop all alerts: ${opts.unsubscribeAllUrl}`,
    headers: {
      "List-Unsubscribe": `<${opts.oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** Free launch period: the listing went live without a fee. */
export function freeListingLiveEmail(
  to: string,
  opts: { listingUrl: string; title: string },
): EmailMessage {
  return {
    to,
    subject: `Your listing is live: ${opts.title}`,
    ...layout({
      heading: "Your listing is live",
      intro: `${opts.title} is now live, free of charge during our launch period. People can now find it in search.`,
      cta: { label: "View your listing", url: opts.listingUrl },
      outro: "Your listing ends automatically after the departure date.",
    }),
  };
}

/** Free launch period: the listing is waiting for a person to check it. */
export function freeListingInReviewEmail(
  to: string,
  opts: { title: string; dashboardUrl: string },
): EmailMessage {
  return {
    to,
    subject: `We’re reviewing your listing: ${opts.title}`,
    ...layout({
      heading: "Your listing is being reviewed",
      intro: `Thanks for posting ${opts.title}. We check some listings before they go live, usually within one working day.`,
      cta: { label: "See your listings", url: opts.dashboardUrl },
      outro: "We’ll email you when it’s published.",
    }),
  };
}

export function listingInReviewEmail(
  to: string,
  opts: { title: string; amount: string; dashboardUrl: string },
): EmailMessage {
  return {
    to,
    subject: `We’re reviewing your listing: ${opts.title}`,
    ...layout({
      heading: "Payment received. Your listing is being reviewed",
      intro: `Thanks. We received your listing fee of ${opts.amount} for ${opts.title}. We check some listings before they go live, usually within one working day.`,
      cta: { label: "See your listings", url: opts.dashboardUrl },
      outro:
        "We’ll email you when it’s published. If we can’t publish it, you’ll get a full refund.",
    }),
  };
}

export function listingDecisionEmail(
  to: string,
  opts: {
    title: string;
    approved: boolean;
    /** Defaults to a luggage space listing. */
    kind?: "space" | "request";
    reason?: string;
    listingUrl: string;
    dashboardUrl: string;
    refunded?: string;
    /** A fee was paid but its refund still has to be made by hand. */
    refundDue?: boolean;
  },
): EmailMessage {
  const noun = opts.kind === "request" ? "parcel request" : "listing";
  return {
    to,
    subject: opts.approved
      ? `Your ${noun} is live: ${opts.title}`
      : `We couldn’t publish your ${noun}: ${opts.title}`,
    ...layout({
      heading: opts.approved ? `Your ${noun} is live` : `We couldn’t publish your ${noun}`,
      intro: opts.approved
        ? `We’ve reviewed ${opts.title} and it’s now live. People can find it in search.`
        : `We’ve reviewed ${opts.title} and can’t publish it.${opts.reason ? ` Reason: ${opts.reason}` : ""}`,
      cta: opts.approved
        ? { label: `View your ${noun}`, url: opts.listingUrl }
        : { label: `See your ${noun}s`, url: opts.dashboardUrl },
      outro: opts.approved
        ? opts.kind === "request"
          ? "Your request ends automatically after the date you need the item by."
          : "Your listing ends automatically after the departure date."
        : opts.refunded
          ? `We’ve refunded your listing fee of ${opts.refunded}. It can take 5–10 days to appear on your statement.`
          : opts.refundDue
            ? "Your listing fee will be refunded. If you have questions, reply via our contact page."
            : "If you have questions, please get in touch through our contact page.",
    }),
  };
}

export function listingRemovedEmail(
  to: string,
  opts: { title: string; reason: string; dashboardUrl: string; kind?: "space" | "request" },
): EmailMessage {
  const noun = opts.kind === "request" ? "parcel request" : "listing";
  return {
    to,
    subject: `Your ${noun} was removed: ${opts.title}`,
    ...layout({
      heading: `We removed your ${noun}`,
      intro: `We removed ${opts.title} because it doesn’t meet our rules. Reason: ${opts.reason}`,
      cta: { label: `See your ${noun}s`, url: opts.dashboardUrl },
      outro: `If you think this is a mistake, contact us through the contact page and include the ${noun} details.`,
    }),
  };
}

export function newMessageEmail(
  to: string,
  opts: { recipientName: string; fromName: string; listingLabel: string; url: string },
): EmailMessage {
  return {
    to,
    subject: `New message from ${opts.fromName} on ${brand.name}`,
    ...layout({
      heading: `You have a new message`,
      intro: `${opts.fromName} sent you a message about ${opts.listingLabel}. For your privacy, we don't put messages in emails. Read and reply on ${brand.name}.`,
      cta: { label: "Read the message", url: opts.url },
      outro:
        "We send one email until you've read the conversation. Never pay in advance or share one-time codes, passwords or ID documents in messages. If something feels wrong, report the conversation.",
    }),
  };
}

/**
 * Support emails name the request only by its reference. Anyone can type any
 * address into the contact form, so nothing they wrote is repeated here.
 */
export function supportReceivedEmail(
  to: string,
  opts: { reference: string; url: string },
): EmailMessage {
  return {
    to,
    subject: `We received your request (${opts.reference})`,
    ...layout({
      heading: "We received your request",
      intro: `Your reference is ${opts.reference}. You can follow it, add details and read our reply on ${brand.name}.`,
      cta: { label: "View your request", url: opts.url },
      outro:
        "Keep this link private: it opens your request. If you didn't contact us, you can ignore this email.",
    }),
  };
}

export function supportReplyEmail(
  to: string,
  opts: { reference: string; url: string | null },
): EmailMessage {
  return {
    to,
    subject: `We replied to your request (${opts.reference})`,
    ...layout({
      heading: "We’ve replied to your request",
      intro: opts.url
        ? `There’s a new reply to ${opts.reference}. For your privacy, we don’t put it in this email.`
        : `There’s a new reply to ${opts.reference}. Open the private link you were given when you sent it to read our answer.`,
      cta: opts.url ? { label: "Read the reply", url: opts.url } : undefined,
      outro: `We’ll only discuss this request on ${brand.name}. If someone contacts you elsewhere about it, don’t share personal details with them.`,
    }),
  };
}
