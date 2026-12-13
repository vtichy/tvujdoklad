import { PaymentEditor, PaymentList, type PaymentEditorState } from '../features/payments';
import { splitLayoutClassName } from '../shared/ui/splitLayout';

interface PaymentsPageProps {
  payments: PaymentEditorState;
  vatPayer: boolean;
  detailFirst: boolean;
}

export function PaymentsPage({ payments, vatPayer, detailFirst }: PaymentsPageProps) {
  return (
    <section
      className={splitLayoutClassName(
        payments.listCollapsed,
        detailFirst && payments.selected !== null,
      )}
    >
      <PaymentList payments={payments} />
      <div className="pane-editor">
        <PaymentEditor payments={payments} vatPayer={vatPayer} />
      </div>
    </section>
  );
}
