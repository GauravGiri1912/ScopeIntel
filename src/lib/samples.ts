/** Example requests written by the team. None of these is a real client. */
export const SAMPLES = [
  { id: "bakery", label: "Bakery website", text: "Hi! We need a modern website for our bakery. It should have a home page, menu and contact page, and customers should be able to order cakes online. Please keep it simple. We'll send the photos. We need it ASAP, definitely before our opening on 14 March. Budget is around ₹60,000." },
  { id: "store", label: "Online shop, detailed", text: "We sell handmade furniture and want to replace our old Instagram-only setup with a proper online store.\n\nCustomers must be able to browse by room, filter by price and wood type, save favourites and check out with card or UPI. We need customer accounts with order history. Our two warehouse staff should see new orders and mark them as shipped, but only I should be able to change prices.\n\nWe have about 140 products at the moment. Product photos are ready, descriptions are not. The site must be built with Next.js because our in-house developer will maintain it, and it has to connect to our existing Tally accounting software.\n\nDelivery charges depend on the pincode. We don't need a mobile app right now. Maybe a blog later.\n\nThe site should be fast and secure, and work well on phones. We would like to launch before Diwali. Budget is ₹4,50,000 maximum, including the first year of hosting." },
  { id: "conflict", label: "Conflicting request", text: "We want a 5 page site: Home, About, Services, Blog, Shop, Contact and FAQ. No online payments. Customers should be able to pay by card. It must be live by 10 April. Our launch event is on 2 April and the site has to be ready before it." },
  { id: "vague", label: "One vague line", text: "Build a modern website quickly." },
] as const;

/** A made-up chat. The designer offers five pages, payment and a price. The client never says yes to any of it in words. */
export const CHAT_SAMPLE = `28/12/2026, 10:02 am - Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.
28/12/2026, 10:02 am - Meera: Hi! We need a website for our bakery
28/12/2026, 10:05 am - Rohan: Sure. I can do home, menu, gallery, blog and contact. 5 pages, ok?
28/12/2026, 10:06 am - Meera: Haan
28/12/2026, 10:07 am - Meera: Customers should be able to order cakes online
28/12/2026, 10:09 am - Rohan: And I will add online payment and an admin panel
28/12/2026, 10:11 am - Meera: Let me think about payment
28/12/2026, 10:12 am - Rohan: Total ₹60,000, ready in 3 weeks
28/12/2026, 10:15 am - Meera: Our budget is ₹50,000
28/12/2026, 10:15 am - Meera: We open on 14 March and the website must be live before that
28/12/2026, 10:16 am - Meera: <Media omitted>
28/12/2026, 10:16 am - Meera: I will send the photos
28/12/2026, 10:18 am - Rohan: Two rounds of changes are included
28/12/2026, 10:18 am - Meera: Ok 👍`;
