import { Icon } from '../../../shared/ui/Icon';
import { ListPaneToggle } from '../../../shared/ui/ListPaneToggle';
import { VirtualRows } from '../../../shared/ui/VirtualRows';
import type { ContactEditorState } from '../hooks/useContactEditor';
import { linkedDokladCountLabel } from '../model/contacts';

interface ContactListProps {
  contacts: ContactEditorState;
  vatPayer: boolean;
}

export function ContactList({ contacts, vatPayer }: ContactListProps) {
  return (
    <div className="pane-list">
      <ListPaneToggle
        collapsed={contacts.listCollapsed}
        onToggle={contacts.toggleList}
        placement="rail"
      />
      <div className="pane-list-body">
        <div className="section-head pane-list-head">
          <h3>Kontakty</h3>
          <span className="list-count" aria-hidden="true">
            {contacts.visible.length}
          </span>
          <ListPaneToggle
            collapsed={contacts.listCollapsed}
            onToggle={contacts.toggleList}
            placement="header"
          />
        </div>
        <div className="toolbar pane-actions">
          <button type="button" className="btn btn-primary" onClick={() => contacts.create()}>
            <Icon name="plus" size={16} />
            Nový kontakt
          </button>
        </div>
        <label className="list-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder="Hledat název, IČO nebo město"
            aria-label="Hledat v kontaktech"
            value={contacts.search}
            onChange={(e) => contacts.setSearch(e.target.value)}
          />
        </label>
        <VirtualRows
          items={contacts.visible}
          itemKey={(contact) => contact.id}
          renderRow={(contact, row) => (
            <div
              {...row}
              key={contact.id}
              role="button"
              tabIndex={0}
              aria-current={contacts.resolvedId === contact.id ? 'true' : undefined}
              className={`list-item ${contacts.resolvedId === contact.id ? 'selected' : ''}`}
              onClick={() => contacts.select(contact.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  contacts.select(contact.id);
                }
              }}
            >
              <div className="list-item-main">
                <strong>{contact.companyName || 'Bez názvu'}</strong>
                <span>
                  {[
                    contact.city,
                    linkedDokladCountLabel(contacts.invoiceCounts.get(contact.id) ?? 0),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <div className="list-item-side list-item-side--ids">
                <span>{contact.ico ? `IČO ${contact.ico}` : 'Bez IČO'}</span>
                {vatPayer && contact.dic && <span>{contact.dic}</span>}
              </div>
            </div>
          )}
        >
          {contacts.visible.length === 0 && (
            <div className="list-empty" role="status">
              {contacts.hasStoredOrDraftContacts ? (
                <>
                  <strong>Hledání nic nenašlo.</strong>
                  <p>Zkuste jiný výraz.</p>
                </>
              ) : (
                <>
                  <strong>Zatím tu nejsou žádné kontakty.</strong>
                  <p>
                    Prvního odběratele nebo dodavatele přidáte tlačítkem Nový kontakt. Údaje
                    doplníte z ARES podle IČO.
                  </p>
                </>
              )}
            </div>
          )}
        </VirtualRows>
      </div>
    </div>
  );
}
