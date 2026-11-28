export const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
] as const;

export const steps = [
  {
    title: "Add the person",
    body: "Enter their WhatsApp number or email, pick your relationship, the occasion and where they live.",
    emoji: "👤",
  },
  {
    title: "Record your greeting",
    body: "Upload a short video or type a heartfelt message. Preview it exactly as they will see it.",
    emoji: "🎥",
  },
  {
    title: "We deliver at midnight",
    body: "Your greeting lands on WhatsApp and email at 12:00 AM in their time zone. You'll be the first to wish them.",
    emoji: "🕛",
  },
] as const;

export const features = [
  {
    title: "WhatsApp + Email delivery",
    body: "Sent through the official WhatsApp Business API with an email backup, so it always arrives.",
    icon: "MessageCircle",
  },
  {
    title: "Their midnight, not yours",
    body: "Tell us the recipient's city. We handle time zones and daylight saving so you're first in their inbox.",
    icon: "Globe",
  },
  {
    title: "Personal video greetings",
    body: "Record from your phone or upload a clip. We convert, compress and host it on a beautiful greeting page.",
    icon: "Video",
  },
  {
    title: "Relationship-aware",
    body: "Partner, parent, friend or colleague. Templates and tone adapt to who the greeting is for.",
    icon: "Heart",
  },
  {
    title: "Smart reminders",
    body: "Get nudged a few days before every date so you have time to record something special.",
    icon: "BellRing",
  },
  {
    title: "AI video greetings",
    body: "Coming soon: turn a few photos and a message into a cinematic greeting video in seconds.",
    icon: "Sparkles",
    badge: "Coming soon",
  },
] as const;

export const occasions = [
  { label: "Birthday", emoji: "🎂" },
  { label: "Anniversary", emoji: "💍" },
  { label: "Work anniversary", emoji: "🏆" },
  { label: "Graduation", emoji: "🎓" },
  { label: "New baby", emoji: "🍼" },
  { label: "Custom date", emoji: "✨" },
] as const;

export const plans = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    description: "For remembering the people closest to you.",
    features: [
      "Unlimited text greetings",
      "3 video greetings per year",
      "WhatsApp + email delivery",
      "Midnight local-time scheduling",
    ],
    cta: "Start free",
    highlighted: false,
  },
  {
    name: "Plus",
    price: "$29",
    period: "per year",
    description: "For people who never want to miss a date again.",
    features: [
      "Unlimited video greetings",
      "Premium animated templates & music",
      "Group greetings with friends",
      "Reminders 7, 3 and 1 day before",
      "Priority delivery",
    ],
    cta: "Get Plus",
    highlighted: true,
  },
  {
    name: "Teams",
    price: "$2",
    period: "per employee / month",
    description: "Birthdays and work anniversaries, on autopilot for HR.",
    features: [
      "Company-branded templates",
      "Greetings from the CEO or manager",
      "HR system & calendar import",
      "Analytics and delivery reports",
    ],
    cta: "Talk to us",
    highlighted: false,
  },
] as const;

export const faqs = [
  {
    q: "How do you send the WhatsApp message?",
    a: "We use the official WhatsApp Business Platform with approved message templates. The recipient receives a short message with your greeting video and a link to a personal greeting page. They don't need to install anything.",
  },
  {
    q: "What does 'midnight in their time zone' mean?",
    a: "When you add someone, you choose their city or country. We convert that to a time zone and deliver the greeting at 12:00 AM local time on the day, even if you live on the other side of the world.",
  },
  {
    q: "Do I need to record a new video every year?",
    a: "No. Recurring dates are remembered automatically. We'll remind you a few days before so you can record something fresh, or we can resend your saved greeting if you prefer.",
  },
  {
    q: "Is my contact's information safe?",
    a: "Yes. Numbers, emails and dates are encrypted at rest, never sold, and recipients can opt out from any message. You can delete a contact and all their data at any time.",
  },
  {
    q: "Can my company use it for employees?",
    a: "Absolutely. The Teams plan imports birthdays and start dates from your HR system and sends branded greetings for birthdays and work anniversaries, with delivery reports for HR.",
  },
] as const;
