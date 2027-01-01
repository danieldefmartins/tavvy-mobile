/**
 * Opens the phone's own "new contact" page with everything filled in. The person
 * presses Save there, so Tavvy never asks for, or gets, access to the address book.
 */
import * as IntentLauncher from 'expo-intent-launcher';

export type NewContact = { name: string; company?: string; jobTitle?: string; phone?: string; email?: string; notes?: string };

export async function openNewContact(contact: NewContact): Promise<void> {
  const extra = Object.fromEntries(Object.entries({
    name: contact.name, company: contact.company, job_title: contact.jobTitle,
    phone: contact.phone, email: contact.email, notes: contact.notes,
  }).filter(([, value]) => !!value)) as Record<string, string>;
  await IntentLauncher.startActivityAsync('android.intent.action.INSERT', { type: 'vnd.android.cursor.dir/contact', extra });
}
