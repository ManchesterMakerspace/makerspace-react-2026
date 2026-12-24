import * as React from "react";
import { memberToRenewal } from "ui/member/utils";
import RenewalForm, { RenewForm } from "ui/common/RenewalForm";
import { adminUpdateMember, isApiErrorResponse, MemberSummary, Member } from "makerspace-ts-api-client";
import useWriteTransaction from "../hooks/useWriteTransaction";
import { ActionButton } from "../common/ButtonRow";
import useModal from "../hooks/useModal";
import Form from "../common/Form";
import { useHouseholdSetupToast } from "./householdSetup";
import { allowsGift, giftReason } from "./renewalReasons";
import { ToastStatus, useToastContext } from "components/Toast/Toast";


const RenewMember: React.FC<{ member: Member | MemberSummary, onRenew: () => void }> = ({ member = {} as MemberSummary, onRenew }) => {
  const { isOpen, openModal, closeModal } = useModal();
  const formRef = React.useRef<RenewalForm>(null);

  const showHouseholdToast = useHouseholdSetupToast();
  const toast = useToastContext();
  const onSuccess = React.useCallback(({ reset }) => {
    closeModal();
    onRenew();
    showHouseholdToast(member);
    reset();
  }, [closeModal, onRenew, member, showHouseholdToast]);
  const {
    isRequesting: memberRenewing,
    error: renewError,
    reset,
    call: renew,
  } = useWriteTransaction(adminUpdateMember, onSuccess);

  const onSubmit = React.useCallback(async (form: Form) => {
    const validUpdate: RenewForm = await formRef.current.validate(form);

    if (!form.isValid()) return;

    const gift = form.getValues().renewalReason === giftReason;
    const result = await renew({ id: member.id, body: validUpdate });
    if (!gift) return;
    if (isApiErrorResponse(result)) {
      if (result.error?.message?.includes("already been redeemed")) {
        reset();
        await form.setError("giftReference", result.error.message);
      }
    } else if ((result.data as Member & { fobIssued?: boolean }).fobIssued === false) {
      toast.create({ status: ToastStatus.Info, message: "Gift certificate redeemed. Membership time is held until the first fob is issued." });
    }
  }, [renew, member, reset, toast]);

  return (
    <>
      <ActionButton
        id="members-list-renew"
        color="primary"
        variant="outlined"
        disabled={!member.id}
        label="Renew"
        onClick={openModal}
      />
      {isOpen && (
        <RenewalForm membership
          giftAllowed={allowsGift(member)}
          ref={formRef}
          title="Renew Membership"
          entity={memberToRenewal(member)}
          isOpen={true}
          isRequesting={memberRenewing}
          error={renewError}
          onClose={closeModal}
          onSubmit={onSubmit}
        />
      )}
    </>
  );
}

export default RenewMember;
