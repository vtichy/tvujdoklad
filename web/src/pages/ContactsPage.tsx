import { ContactEditor, ContactList, type ContactEditorState } from '../features/contacts';
import { splitLayoutClassName } from '../shared/ui/splitLayout';

interface ContactsPageProps {
  contacts: ContactEditorState;
  vatPayer: boolean;
  detailFirst: boolean;
}

export function ContactsPage({ contacts, vatPayer, detailFirst }: ContactsPageProps) {
  return (
    <section
      className={splitLayoutClassName(
        contacts.listCollapsed,
        detailFirst && contacts.draft !== null,
      )}
    >
      <ContactList contacts={contacts} vatPayer={vatPayer} />

      <div className="pane-editor">
        <ContactEditor contacts={contacts} vatPayer={vatPayer} />
      </div>
    </section>
  );
}
