// @ts-nocheck
import * as React from "react";
import { reasonFields, reasonPayload } from "./renewalReasons";
import kebabCase from "lodash-es/kebabCase";
import Grid from "@mui/material/Grid";
import TextField from "@mui/material/TextField";
import Select from "@mui/material/Select";
import FormLabel from "@mui/material/FormLabel";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";

import { Member } from "makerspace-ts-api-client";

import FormModal from "ui/common/FormModal";
import { fields as memberFormField, MemberRoleOptions } from "ui/member/constants";
import Form from "ui/common/Form";
import { toDatePicker } from "ui/utils/timeToDate";
import { memberStatusLabelMap } from "./MemberStatusLabel";
import { ActiveRentalsStatusNote } from "./activeRentals";
import { states } from "./states";
import { REFERRAL_SIGNUP_SOURCE } from "./signupSources";
import MemberSearchInput from "ui/common/MemberSearchInput";
import { listShops } from "api/toolCheckouts";
import { Shop } from "app/entities/toolCheckout";
import { SignupSourceQuestion } from './SignupSourceQuestion';
import { sourcePayload } from 'api/eventbrite';
const sourceChoice = (member: any) => member?.signupSource === 'eventbrite' ? `event:${member.signupEventbriteEventId}` : member?.signupSource || '';

// Mirrors Member::RESOURCE_MANAGER_TAGGABLE_ROLES on the backend -- an admin
// or board member already manages every shop regardless of this tagging, but
// can still be tagged as a specific shop's point-of-contact (e.g. shown on
// the public workshop page) since that's often who members should reach out
// to in practice, even though their role isn't literally "resource_manager".
const RESOURCE_MANAGER_TAGGABLE_ROLES = ["admin", "board_member", "resource_manager"];

interface OwnProps {
  member?: Member;
  isAdmin: boolean;
  isOpen: boolean;
  isRequesting: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (form: Form) => void;
  title?: string;
  noDialog?: boolean;
  ref?: any;
}

interface State {
  dateChanged: boolean;
  reason: string;
  memberContractOnFile: boolean;
  subscription: boolean;
  silenceEmails: boolean;
  role: string;
  signupSource: string;
  signupSourceDetail: string;
  referredByMemberId: string;
  resourceManagerShopIds: string[];
  shops: Shop[];
}

class MemberForm extends React.Component<OwnProps, State> {
  public formRef: Form;
  private setFormRef = (ref: Form) => this.formRef = ref;

  public constructor(props: OwnProps) {
    super(props);
    this.state = {
      dateChanged: false, reason: "",
      memberContractOnFile: false,
      subscription: false,
      silenceEmails: false,
      role: props.member?.role || "member",
      signupSource: sourceChoice(props.member),
      signupSourceDetail: (props.member as any)?.signupSourceDetail || '',
      referredByMemberId: (props.member as any)?.referredByMemberId || "",
      resourceManagerShopIds: (props.member as any)?.resourceManagerShopIds || [],
      shops: [],
    }
  }

  public componentDidMount() {
    const { member } = this.props;
    this.setState({ 
      memberContractOnFile: member && member.memberContractOnFile || false,
      subscription: member && member.subscription || false,
      silenceEmails: member && !!member.silenceEmails || false,
      role: member?.role || "member",
      signupSource: sourceChoice(member),
      signupSourceDetail: (member as any)?.signupSourceDetail || '',
      referredByMemberId: (member as any)?.referredByMemberId || "",
      resourceManagerShopIds: (member as any)?.resourceManagerShopIds || []
    });
    listShops().then(result => this.setState({ shops: (result.data || []) as Shop[] }));
  }

  public componentDidUpdate(prevProps: OwnProps) {
    const { isOpen, member } = this.props;

    if ((isOpen && !prevProps.isOpen) || (member && member.id !== prevProps.member?.id)) {
      this.setState({ 
        dateChanged: false, reason: "",
        memberContractOnFile: member && member.memberContractOnFile || false,
        subscription: member && member.subscription || false,
        silenceEmails: member && !!member.silenceEmails || false,
        role: member?.role || "member",
        signupSource: sourceChoice(member),
        signupSourceDetail: (member as any)?.signupSourceDetail || '',
        referredByMemberId: (member as any)?.referredByMemberId || "",
        resourceManagerShopIds: (member as any)?.resourceManagerShopIds || []
      });
      this.formRef && this.formRef.resetForm();
    }
  }

  public toggleContract = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { checked } = event.currentTarget;
    this.setState({ memberContractOnFile: checked });
  }

  public togglePaypal = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { checked } = event.currentTarget;
    this.setState({ subscription: checked });
  }

  public toggleEmailNotifications = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { checked } = event.currentTarget;
    this.setState({ silenceEmails: !checked });
  }

  public validate = async (form: Form): Promise<Member> => {
    const { isAdmin, member } = this.props;
    const { silenceEmails, memberContractOnFile, subscription } = this.state;
    const fields = memberFormField(isAdmin, member);
    const dateChanged = fields.expirationTime &&
      form.getValues()[fields.expirationTime.name] !== (toDatePicker(member.expirationTime) || "");
    const updatedMember = await form.simpleValidate<Member>(fields);
    return {
      ...updatedMember,
      ...(fields.expirationTime && { expirationTime: dateChanged ? updatedMember.expirationTime ?? null : undefined }),
      ...(fields.expirationTime && await reasonPayload(form, dateChanged)),
      ...isAdmin && sourcePayload(this.state.signupSource, this.state.signupSourceDetail),
      silenceEmails,
      memberContractOnFile,
      subscription,
      // The linked referrer only applies to "friend"; sending blank clears it.
      ...isAdmin && { referredByMemberId: this.state.signupSource === REFERRAL_SIGNUP_SOURCE ? this.state.referredByMemberId : "" },
      resourceManagerShopIds: RESOURCE_MANAGER_TAGGABLE_ROLES.includes(this.state.role) ? this.state.resourceManagerShopIds : [],
    };
  }

  public toggleResourceManagerShop = (shopId: string) => {
    this.setState(({ resourceManagerShopIds }) => ({
      resourceManagerShopIds: resourceManagerShopIds.includes(shopId)
        ? resourceManagerShopIds.filter(id => id !== shopId)
        : [...resourceManagerShopIds, shopId]
    }));
  }

  private renderFormContents = () => {
    const { member = {} as Member, isAdmin } = this.props;
    const fields = memberFormField(isAdmin, member);

    return (<Grid container spacing={3}>
      <Grid size={{ xs: 6 }}>
        <TextField
          fullWidth
          required
          value={member.firstname}
          label={fields.firstname.label}
          name={fields.firstname.name}
          id={fields.firstname.name}
          placeholder={fields.firstname.placeholder}
        />
      </Grid>
      <Grid size={{ xs: 6 }}>
        <TextField
          fullWidth
          required
          value={member.lastname}
          label={fields.lastname.label}
          name={fields.lastname.name}
          id={fields.lastname.name}
          placeholder={fields.lastname.placeholder}
        />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField
          fullWidth
          required
          value={member.email}
          label={fields.email.label}
          name={fields.email.name}
          id={fields.email.name}
          placeholder={fields.email.placeholder}
          type="email"
        />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField
          fullWidth
          value={member.phone}
          label={fields.phone.label}
          name={fields.phone.name}
          id={fields.phone.name}
          placeholder={fields.phone.placeholder}
          type="phone"
        />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField
          fullWidth
          required={!isAdmin}
          value={member.address && member.address.street}
          label={fields.street.label}
          name={fields.street.name}
          id={fields.street.name}
          placeholder={fields.street.placeholder}
        />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TextField
          fullWidth
          value={member.address && member.address.unit}
          label={fields.unit.label}
          name={fields.unit.name}
          id={fields.unit.name}
          placeholder={fields.unit.placeholder}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 12, md: 5 }}>
        <TextField
          fullWidth
          required={!isAdmin}
          value={member.address && member.address.city}
          label={fields.city.label}
          name={fields.city.name}
          id={fields.city.name}
          placeholder={fields.city.placeholder}
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
      <FormLabel htmlFor={fields.state.name}>{fields.state.label}</FormLabel>
        <Select
          id={fields.state.name} name={fields.state.name}
          value={member.address && member.address.state}
          fullWidth
          native
          required={!isAdmin}
          placeholder={fields.state.placeholder}
        >
          {[<option id={`${fields.state.name}-option-none`} key={"none"} value={""}>{fields.state.placeholder}</option>].concat(Object.keys(states).map(
            (key) => <option id={`${fields.state.name}-option-${kebabCase(key)}`} key={kebabCase(key)} value={key}>{key}</option>))}
        </Select>
      </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <TextField
          fullWidth
          required={!isAdmin}
          value={member.address && member.address.postalCode}
          label={fields.postalCode.label}
          name={fields.postalCode.name}
          id={fields.postalCode.name}
          placeholder={fields.postalCode.placeholder}
        />
      </Grid>

      <Grid size={{ xs: 12 }}>
        <FormControlLabel
          control={
            <Checkbox
              name={fields.silenceEmails.name}
              id={fields.silenceEmails.name}
              value={fields.silenceEmails.name}
              checked={!this.state.silenceEmails}
              onChange={this.toggleEmailNotifications}
              
            />
          }
          label={fields.silenceEmails.label}
        />
      </Grid>
      {isAdmin && (
        <>
          {fields.expirationTime && ( // Dont display expiration for creation
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                value={toDatePicker(member.expirationTime)}
                label={fields.expirationTime.label}
                name={fields.expirationTime.name}
                onChange={event => this.setState({ dateChanged: event.target.value !== (toDatePicker(member.expirationTime) || "") })}
                placeholder={fields.expirationTime.placeholder}
                type="date"
                slotProps={{
                  inputLabel: { shrink: true },
                }}
              />
            </Grid>
          )}
          {this.state.dateChanged && <Grid size={{ xs: 12 }}>
            {reasonFields(this.state.reason, reason => this.setState({ reason }))}
          </Grid>}
          <Grid size={{ xs: 12 }}>
            <FormLabel htmlFor={fields.status.name}>{fields.status.label}</FormLabel>
            <Select
              id={fields.status.name} name={fields.status.name}
              value={member.status || Object.keys(memberStatusLabelMap)[0]}
              fullWidth
              native
              required
              placeholder={fields.status.placeholder}
            >
              {Object.entries(memberStatusLabelMap).map(
                ([key, value]) => <option id={`${fields.status.name}-option-${kebabCase(key)}`} key={kebabCase(key)} value={key}>{value}</option>)}
            </Select>
            <ActiveRentalsStatusNote member={member} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <FormLabel htmlFor={fields.role.name}>{fields.role.label}</FormLabel>
            <Select
              id={fields.role.name} name={fields.role.name}
              value={this.state.role}
              onChange={event => this.setState({ role: event.target.value as string })}
              fullWidth
              native
              required
              placeholder={fields.role.placeholder}
            >
              {Object.entries(MemberRoleOptions).map(
                ([key, value]) => <option id={`${fields.role.name}-option-${kebabCase(key)}`} key={kebabCase(key)} value={key}>{value}</option>)}
            </Select>
          </Grid>
          {RESOURCE_MANAGER_TAGGABLE_ROLES.includes(this.state.role) && (
            <Grid size={{ xs: 12 }}>
              <FormLabel component="legend">
                {this.state.role === "resource_manager" ? "Managed Shops *" : "Managed Shops (optional)"}
              </FormLabel>
              <Typography variant="caption" color="textSecondary" display="block" gutterBottom>
                {this.state.role === "resource_manager"
                  ? "Resource Manager authority applies only to these shops."
                  : "This role already manages every shop -- tagging one here just lists this person as that shop's point-of-contact (e.g. on the workshop page)."}
              </Typography>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {this.state.shops.map(shop => (
                  <Chip
                    key={shop.id}
                    label={shop.name}
                    clickable
                    onClick={() => this.toggleResourceManagerShop(shop.id)}
                    color={this.state.resourceManagerShopIds.includes(shop.id) ? "primary" : "default"}
                    variant={this.state.resourceManagerShopIds.includes(shop.id) ? "filled" : "outlined"}
                  />
                ))}
              </div>
              {this.state.role === "resource_manager" && this.state.resourceManagerShopIds.length === 0 && (
                <Typography variant="caption" color="error">Select at least one shop.</Typography>
              )}
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <FormLabel htmlFor={fields.notes.name}>{fields.notes.label}</FormLabel>
            <TextField
              id={fields.notes.name} name={fields.notes.name}
              value={member.notes}
              fullWidth
              multiline
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <input type="hidden" name={fields.signupSource.name} value={sourcePayload(this.state.signupSource).signupSource} />
            <SignupSourceQuestion value={this.state.signupSource} detail={this.state.signupSourceDetail}
              onChange={value => this.setState({ signupSource: value })} onDetail={value => this.setState({ signupSourceDetail: value })}
              savedEvent={(member as any).signupEventbriteEventSnapshot ? { id: (member as any).signupEventbriteEventId, ...(member as any).signupEventbriteEventSnapshot } : undefined} />
          </Grid>
          {this.state.signupSource === REFERRAL_SIGNUP_SOURCE && (
            <Grid size={{ xs: 12 }}>
              <FormLabel component="legend">Link the member who referred them</FormLabel>
              <MemberSearchInput
                name="member-form-referredByMember"
                placeholder="Search members by name or email..."
                excludeIds={member.id ? [member.id] : []}
                initialSelection={(member as any).referredByMemberId
                  ? { value: (member as any).referredByMemberId, label: (member as any).referredByMemberName || "", id: (member as any).referredByMemberId }
                  : undefined}
                onChange={selection => this.setState({ referredByMemberId: selection?.value || "" })}
              />
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <FormControlLabel
              control={
                <Checkbox
                  required={!(member && member.id)}
                  name={fields.memberContractOnFile.name}
                  id={fields.memberContractOnFile.name}
                  value={fields.memberContractOnFile.name}
                  checked={this.state.memberContractOnFile}
                  onChange={this.toggleContract}
                  
                />
              }
              label={fields.memberContractOnFile.label}
            />
          </Grid>
          {member && (
             <Grid size={{ xs: 12 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    name={fields.subscription.name}
                    id={fields.subscription.name}
                    value={fields.subscription.name}
                    checked={this.state.subscription}
                    onChange={this.togglePaypal}
                    
                  />
                }
                label={fields.subscription.label}
              />
            </Grid>
          )}
        </>
      )}
      {/* TODO Permissions (Select) */}
    </Grid>)
  }

  public render(): JSX.Element {
    const { isOpen, onClose, isRequesting, error, onSubmit, member, isAdmin, title, noDialog } = this.props;
    const contents = this.renderFormContents();
    const formProps = {
      id: "member-form",
      loading: isRequesting,
      isOpen,
      closeHandler: onClose,
      title: title ? title : `Update ${member ? `${member.firstname} ${member.lastname}` : "Member"}`,
      onSubmit,
      submitText: "Save",
      error,
    }

    if (noDialog) {
      return <Form ref={this.setFormRef} {...formProps}>{contents}</Form>;
    } else {
      return <FormModal formRef={this.setFormRef} {...formProps}>{contents}</FormModal>;
    }
  }
}

export default MemberForm;
