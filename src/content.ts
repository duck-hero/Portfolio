// Everything the page says lives here. Edit this file to update the portfolio.

export const person = {
  fullName: 'Nguyễn Việt Hùng',
  first: 'Việt',
  last: 'Hùng',
  role: 'Full-stack developer in Hà Nội',
  intro: 'I build Shopify apps and mobile apps, from the database up to the button you tap. The duck handles the heroics.',
  email: 'hnv2311@gmail.com',
  cvUrl: '', // put the PDF in public/ and write '/cv.pdf' here: the CV buttons appear by themselves
  blogUrl: 'https://www.hocduthu.com/',
  links: [
    { label: 'GitHub', href: 'https://github.com/viethung23' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/nguyen-hung-3a9b0226a/' },
    { label: 'Facebook', href: 'https://www.facebook.com/hungnv2301' },
    { label: 'Blog', href: 'https://www.hocduthu.com/' },
  ],
}

export const about = {
  title: 'From the first table to the last tap',
  body: [
    'I have worked as a developer since 2024. These days that means Shopify apps in Rails and React, and mobile apps in Swift, Kotlin and Flutter with Go behind them.',
    'What I like most is still the part users never see: a slow query made fast, a video that starts right away, a deploy nobody has to think about.',
  ],
}

export type Job = { period: string; company: string; role: string; points: string[]; stat?: { value: string; label: string }[] }

export const jobs: Job[] = [
  {
    period: '2025 – now',
    company: 'HDG / Fordeer Commerce',
    role: 'Full-stack developer',
    points: [
      'Build ReelPik, a shoppable video app for Shopify: importing social videos, the player on the store page, product bundles and the analytics behind them.',
      'Work across the other Shopify apps too, from invoices and product labels to pre-orders and pop-ups.',
      'Brought QR payments and live delivery updates from GHTK and ViettelPost to OSAS, the in-house CRM, then upgraded it to Ruby 3.3 and Rails 8.',
    ],
  },
  {
    period: 'Jul 2024 – Dec 2024',
    company: 'Vũ Thảo Software Solution',
    role: '.NET developer, R&D',
    points: [
      'Moved SharePoint and SQL Server records into a new system for Becamex Bình Phước, with every record accounted for.',
      'Split slow APIs into their own processes and rebuilt role-based menu queries on full-text search.',
    ],
    stat: [
      { value: '10,000+', label: 'records migrated' },
      { value: '40%', label: 'lower latency' },
      { value: '30%', label: 'faster menu queries' },
    ],
  },
]

export const projects = [
  {
    name: 'ReelPik',
    kind: 'Shoppable videos for Shopify',
    body: 'Turns TikTok and Instagram videos into videos you can shop from, right on the store page. I work on it with the team at every layer: video import, the player, product bundles and analytics.',
    stack: ['Ruby on Rails', 'React', 'TypeScript', 'PostgreSQL'],
    links: [
      { label: 'Shopify App Store', href: 'https://apps.shopify.com/reelpik-shoppable-videos-ugc' },
      { label: 'Website', href: 'https://reelpik.com/' },
    ],
  },
  {
    name: 'ArgusCam',
    kind: 'A packing video for every order',
    body: 'Scan a shipping label and it starts recording, with the code and time stamped on every frame. I wrote the iOS app, the Android app and the backend. Scan this parcel to get it.',
    stack: ['Swift', 'Kotlin', 'Go', 'PostgreSQL', 'Cloudflare R2'],
    links: [{ label: 'App Store', href: 'https://apps.apple.com/app/id6779910846' }],
  },
  {
    name: 'Fordeer Invoice',
    kind: 'Order printing for Shopify',
    body: 'Prints, downloads and emails invoices and packing slips, one order at a time or in bulk. My part in the team: bundle items on the invoice, email automation and product analytics.',
    stack: ['Ruby on Rails', 'React', 'TypeScript', 'PostgreSQL'],
    links: [{ label: 'Shopify App Store', href: 'https://apps.shopify.com/fordeer-invoice-order-printer' }],
  },
]

export const skills = [
  { group: 'Languages', items: ['TypeScript', 'Ruby', 'Go', 'Swift', 'Kotlin', 'C#'] },
  { group: 'Frameworks', items: ['Ruby on Rails', 'React', 'SwiftUI', 'Compose', 'Flutter', '.NET'] },
  { group: 'Data', items: ['PostgreSQL', 'Redis', 'SQL Server'] },
  { group: 'Shipping', items: ['Shopify', 'Docker', 'GitHub Actions', 'Cloudflare', 'Fly.io'] },
]

export const posts = [
  { title: 'A .NET project with Clean Architecture', body: 'A sample project with MediatR, CQRS and Identity, ready to copy.', href: 'https://www.hocduthu.com/2024/07/project-net-mau-su-dung-clean.html' },
  { title: 'Self-hosted runners in GitHub Actions', body: 'Set up your own CI server and let it build and push Docker images.', href: 'https://www.hocduthu.com/2024/05/self-hosted-runner-trong-github-action.html' },
  { title: 'Golden rules for REST APIs', body: 'The principles worth following when you design one.', href: 'https://www.hocduthu.com/2024/05/rest-api-nhung-nguyen-tac-vang-khi.html' },
]
