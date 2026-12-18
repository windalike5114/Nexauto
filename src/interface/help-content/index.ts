export type HelpQuestion = {
  id?: 'installation' | 'shipping' | 'returns-warranty';
  question: string;
  answer: string;
  href?: '/wiper-installation-guides' | '/contact' | '/shipping' | '/returns' | '/warranty' | '/parts';
  linkLabel?: string;
};

export const helpQuestions: HelpQuestion[] = [
  {
    question: 'How do I find the correct wiper blades?',
    answer: 'Select your make, model, year and vehicle version in the vehicle finder. Check the returned blade lengths and fitment conditions. A matching model name alone does not confirm compatibility.',
    href: '/parts', linkLabel: 'Find parts for your vehicle',
  },
  {
    question: 'How do I identify my wiper arm connection?',
    answer: 'Compare the shape, release mechanism and dimensions of your wiper arm and supplied adapter with the installation guide. If they differ, send support a clear photo before fitting.',
    href: '/wiper-installation-guides', linkLabel: 'View installation guides',
  },
  {
    question: 'Are 16 mm and 19 mm push button adapters interchangeable?',
    answer: 'Treat these as different connections. Match the exact arm and supplied adapter, including the release mechanism. Width alone does not confirm compatibility; never force an adapter that does not align or lock.',
  },
  {
    question: 'Does a front wiper pair include a rear blade?',
    answer: 'A front pair contains one driver-side and one passenger-side blade. Rear-wiper availability is shown separately for the selected vehicle. Check the rear option and order summary before buying.',
  },
  {
    id: 'installation',
    question: 'Can I install the wipers myself?',
    answer: 'Most wiper installations do not require specialist tools. Follow your vehicle manual and the guide for your supplied adapter. Support the arm, protect the windscreen and check the blade locks securely before use.',
    href: '/wiper-installation-guides', linkLabel: 'Choose your adapter guide',
  },
  {
    question: 'Why do my wipers leave streaks or make noise?',
    answer: 'Check that the windscreen is clean, the protective sleeve is removed and the blades are seated correctly. Test with water or washer fluid, not on dry glass. Contact support if the problem continues.',
    href: '/contact', linkLabel: 'Ask for installation support',
  },
  {
    question: 'Why do I need to check the engine when choosing an oil filter?',
    answer: 'The same vehicle model and year can have different engines and filter designs. Confirm the engine, filter construction, dimensions and any thread or seal details against the product and fitment information.',
  },
  {
    question: 'How do I confirm the correct brake pad set?',
    answer: 'Check the exact vehicle version, front or rear axle position, dimensions and applicable fitment conditions. A shared reference number or vehicle model name alone is not a complete fitment check.',
  },
  {
    question: 'Can H4, H7 and H11 bulbs be swapped?',
    answer: 'These are different bulb types with different bases and connections. Check your vehicle manual or existing bulb, then match the model, base, voltage and power before ordering.',
  },
  {
    question: 'Do I need an account to order?',
    answer: 'No. You can complete checkout as a guest. After payment, you can optionally create an account using the same email to view order history and save vehicles.',
  },
  {
    question: 'Are prices in New Zealand Dollars?',
    answer: 'Yes. Prices are displayed and charged in NZD unless otherwise stated.',
  },
  {
    id: 'shipping',
    question: 'How quickly are orders dispatched?',
    answer: 'Most in-stock orders are processed within 1 business day after successful payment. Check the shipping page and checkout for current delivery information and charges.',
    href: '/shipping', linkLabel: 'Shipping information',
  },
  {
    question: 'Can you help confirm fitment?',
    answer: 'Contact us with your make, model, year, vehicle version and any engine, chassis or existing part number information. For wipers, include a clear photo of the arm and supplied adapter where possible.',
    href: '/contact', linkLabel: 'Contact fitment support',
  },
  {
    id: 'returns-warranty',
    question: 'What if I receive the wrong item?',
    answer: 'Contact us as soon as possible and before installation if the item appears unsuitable. Once confirmed, we will arrange the next step according to our returns policy.',
    href: '/returns', linkLabel: 'Returns and refunds',
  },
  {
    question: 'How do I request warranty support?',
    answer: 'Contact us with your order number, product name, a description of the issue and clear photos where applicable. Claims are assessed individually; check the warranty policy for coverage and the assessment process.',
    href: '/warranty', linkLabel: 'Warranty information',
  },
];
