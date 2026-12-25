// Who runs the site and how to reach them: the Impressum, the privacy page and the feedback
// link read these, so a change lands everywhere at once. Same operator as Leselichtung's
// Impressum (leselichtung-site, impressum.html).
export const OPERATOR = {
  name: 'Oratio&Co, Tobias Treppmann',
  person: 'Tobias Treppmann',
  street: 'Lückstr. 74',
  city: '10317 Berlin',
  country: { de: 'Deutschland', en: 'Germany' },
};

// To be confirmed by Tobias before this goes live (oratioandco/urbaneclipse#2).
export const CONTACT_EMAIL = 'urbaneclipse@oratio.co';

// The landline for press questions, shown on both home pages beside the address (Tobias, issue
// #25). Written as it should read, with the country code: '+49 30 …'. Empty: the page shows the
// address alone. Only a number Tobias has given for this page goes here.
export const PRESS_PHONE: string = '+49 30 92350227';
/** The number as a `tel:` link wants it: digits and the plus. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^+\d]/g, '')}`;
