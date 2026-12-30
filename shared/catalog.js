export const business = {
  name: 'Riz Digital Printing',
  boothName: 'Say Riz 360 Photo & Videobooth',
  owner: 'Riz Palmero Heraldo',
  logo: '/logo.jpg',
  address: 'Barangay Poblacion Sur, Real Street, Paracale, 4605 Camarines Norte, Philippines',
  phone: '0948 760 5584',
  tel: 'tel:09487605584',
  sms: 'sms:09487605584',
  hours: 'Monday – Sunday, 8:00 AM – 7:00 PM',
  facebook: 'https://www.facebook.com/profile.php?id=100092538356104',
  facebookOwner: 'https://www.facebook.com/rizheraldo',
}
export const priceNote =
  "Prices may go up depending on your event location, to cover fuel and travel. We'll confirm the final total after reviewing your booking. The owner will tell you directly if a location fee applies and how much it adds to your package."
export const services = ['360 Photo & Video Booth', 'Digital Printing', 'Both']
export const eventTypes = ['Wedding', 'Birthday', 'Debut', 'Corporate', 'Fiesta', 'Other']
export const statuses = ['Pending', 'Confirmed', 'Completed', 'Cancelled']
export const peso = (amount) =>
  amount == null ? 'To be confirmed' : '₱' + amount.toLocaleString('en-US')
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila' }).format(new Date())

export const packages = [
  {
    id: 1,
    name: 'Regular Photo w/ Standee Paper',
    price: 4499,
    extension: 1499,
    inclusions: ['2 hours unli shots', '1 hour setting up'],
    freebies: ['Photo A3 size sintra/frame'],
  },
  {
    id: 2,
    name: 'Magnetic Photos',
    price: 5999,
    extension: 2499,
    inclusions: ['2 hours unli shots', '1 hour setting up'],
    freebies: ['Photo A3 size sintra/frame'],
  },
  {
    id: 3,
    name: 'Unli. 360 Video',
    price: 14999,
    magneticPrice: 16998,
    extension: 2999,
    inclusions: ['3 hours unli shots & video', '2 hours setting up', 'Add ₱1,999 for magnetic'],
    freebies: ['Photobooth regular OR LED enclosure', 'Photo A2 size sintra/frame'],
  },
  {
    id: 4,
    name: 'Magazine Booth',
    price: 14999,
    extension: 2999,
    inclusions: ['3 hours unli shots & audio video', '2 hours setting up', 'Magnetic photos'],
    freebies: ['Telephone booth', 'Photo A2 size sintra/frame'],
  },
  {
    id: 5,
    name: 'Magic Mirror Booth (Regular Photos)',
    price: 9999,
    extension: 1999,
    inclusions: ['3 hours unli shots', '2 hours setting up', 'Regular photos w/ photo frame'],
    freebies: ['Telephone booth', 'Photo A2 size sintra/frame'],
  },
  {
    id: 6,
    name: 'Magic Mirror Booth (Magnetic Photos)',
    price: 11999,
    extension: 2499,
    inclusions: ['3 hours unli shots', '2 hours setting up', 'Magnetic photos'],
    freebies: ['Telephone booth', 'Photo A2 size sintra/frame'],
  },
  {
    id: 7,
    name: 'Say Rizthetic',
    price: 9999,
    inclusions: [
      'Magnetic photos/prints',
      'Unli for 3 hours',
      '2 hours setting up',
      'All wooden/aesthetic setup including booth, backdrop and props',
    ],
    freebies: [
      'A2 sintra',
      'Telephone videobooth (unli video message, elegant setup, telephone enclosure)',
    ],
  },
  {
    id: 8,
    name: 'Robooth',
    isNew: true,
    price: 6999,
    magneticPrice: 7999,
    inclusions: ['Unli for 3 hours', '2 hours setting up'],
    freebies: ['A2 sintra'],
  },
  {
    id: 9,
    name: 'Kiddie Booth',
    isNew: true,
    price: 6999,
    magneticPrice: 7999,
    inclusions: ['Unli for 3 hours', '2 hours setting up'],
    freebies: ['A2 sintra'],
  },
  {
    id: 10,
    name: '3 in 1 Booth',
    isNew: true,
    price: 14999,
    extension: 2999,
    inclusions: [
      'Front angle, high angle & video message',
      'Unli for 3 hours',
      '2 hours setting up',
      'Magnetic photos',
    ],
    freebies: ['A2 sintra'],
  },
  {
    id: 11,
    name: 'LED 360 Videobooth',
    price: 19999,
    extension: 2999,
    inclusions: ['Elegant 360 video', '3 hours unli', '2 hours setting up'],
    freebies: ['A2 sintra', 'LED enclosure', 'Say Rizthetic regular frame', 'Telephone videobooth'],
  },
  {
    id: 12,
    name: 'LED 360 + Magazine',
    isNew: true,
    price: 24999,
    extension: 2999,
    inclusions: ['Unli 360 videos', 'Magnetic photos/prints', 'Unli for 3 hours', '2 hours setting up'],
    freebies: [
      'A2 sintra',
      'Telephone videobooth (unli video message, telephone enclosure, elegant setup)',
    ],
  },
]

export const includesSintra = (id) =>
  packages.find(pkg => pkg.id === id)?.freebies.some(item => /sintra/i.test(item)) ?? false
