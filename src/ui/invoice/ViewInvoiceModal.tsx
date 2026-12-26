import * as React from "react";
import { Invoice } from "makerspace-ts-api-client";
import useModal from "../hooks/useModal";
import { ActionButton } from "../common/ButtonRow";
import FormModal from "ui/common/FormModal";
import InvoiceDetails from "./InvoiceDetails";
import SettleInvoiceModal from "./SettleInvoiceModal";
import { useCapabilities } from "app/permissions";
import { giftCertificateId } from "./utils";

interface Props {
  invoice: Invoice;
  onUpdate: () => void;
}

const ViewInvoiceModal: React.FC<Props> = ({ invoice, onUpdate }) => {
  const { canSettleInvoices: isAdmin } = useCapabilities();
  const {isOpen, openModal, closeModal} = useModal();

  return (
    <>
      <ActionButton 
        id="view-invoice-button"
        color="secondary"
        variant="outlined"
        label="View"
        onClick={openModal}
      />
    {isOpen && (
      <FormModal
          id="invoice-details"
          title="Invoice Details"
          isOpen={isOpen}
          closeHandler={closeModal}
          cancelText="Close"
        >
          <InvoiceDetails invoice={invoice}/>
          {isAdmin && !giftCertificateId(invoice) && <SettleInvoiceModal invoice={invoice} onSuccess={onUpdate}/>}
        </FormModal>
      )}
    </>
  )
};

export default ViewInvoiceModal;
