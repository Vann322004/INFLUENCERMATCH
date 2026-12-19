import { wf, workflowLocale } from '../../../i18n/workflow';
export const shortlistNumber = (value: number | null | undefined) => value == null ? wf('noMetric') : value.toLocaleString(workflowLocale(), { maximumFractionDigits: 6 });
export const shortlistDate = (value: string | null | undefined) => value ? value.replace('T', ' ').replace(/(\.\d{3})\d+/, '$1') : wf('noMetric');

const labels: Record<string, string> = {
  get SAVED() { return wf("shortlistSAVED"); }, get READY_TO_CONTACT() { return wf("shortlistREADY_TO_CONTACT"); }, get CONTACTED() { return wf("shortlistCONTACTED"); }, get REMOVED() { return wf("shortlistREMOVED"); },
  get HIGH() { return wf("shortlistHIGH"); }, get MEDIUM() { return wf("shortlistMEDIUM"); }, get LOW() { return wf("shortlistLOW"); },
  get FRESH() { return wf("shortlistFRESH"); }, get STALE() { return wf("shortlistSTALE"); }, get REFRESH_FAILED() { return wf("shortlistREFRESH_FAILED"); },
  get VERIFIED() { return wf("shortlistVERIFIED"); }, get UNVERIFIED() { return wf("shortlistUNVERIFIED"); }, get PENDING() { return wf("shortlistPENDING"); }, get REJECTED() { return wf("shortlistREJECTED"); }, get REVOKED() { return wf("shortlistREVOKED"); },
  get PUBLIC() { return wf("shortlistPUBLIC"); }, get AUTHORIZED() { return wf("shortlistAUTHORIZED"); },
  get UNAVAILABLE() { return wf("shortlistUNAVAILABLE"); }, get READY() { return wf("shortlistREADY"); }, get MANUAL_CONTACT() { return wf("shortlistMANUAL_CONTACT"); }, get ALREADY_CONTACTED() { return wf("shortlistALREADY_CONTACTED"); },
  get IN_APP_PORTAL() { return wf("shortlistIN_APP_PORTAL"); }, get SYSTEM_EMAIL_OUTBOX() { return wf("shortlistSYSTEM_EMAIL_OUTBOX"); },
  get MANUAL_SOCIAL_LINK() { return wf("shortlistMANUAL_SOCIAL_LINK"); }, get EXISTING_INVITATION() { return wf("shortlistEXISTING_INVITATION"); }, get NONE() { return wf("shortlistNONE"); },
  get ADDED() { return wf("shortlistADDED"); }, get ALREADY_EXISTS() { return wf("shortlistALREADY_EXISTS"); }, get RESTORED() { return wf("shortlistRESTORED"); }, get INVALID() { return wf("shortlistINVALID"); }, get FAILED() { return wf("shortlistFAILED"); },
  get NEEDS_PROPOSAL() { return wf("shortlistNEEDS_PROPOSAL"); }, get QUEUED() { return wf("shortlistQUEUED"); }, get SENT() { return wf("shortlistSENT"); },
  get DEAL_STATE_CONFLICT() { return wf("shortlistDEAL_STATE_CONFLICT"); }, get DEAL_REVISION_CONFLICT() { return wf("shortlistDEAL_REVISION_CONFLICT"); },
  get RECOMMENDATION_REQUIRED() { return wf("shortlistRECOMMENDATION_REQUIRED"); },
  get FORBIDDEN() { return wf("shortlistFORBIDDEN"); }, get RESOURCE_NOT_FOUND() { return wf("shortlistRESOURCE_NOT_FOUND"); }, get NOT_FOUND() { return wf("shortlistNOT_FOUND"); },
  get INTERNAL_ERROR() { return wf("shortlistINTERNAL_ERROR"); }, get ACCESS_DENIED() { return wf("shortlistACCESS_DENIED"); }, get UNAUTHENTICATED() { return wf("shortlistUNAUTHENTICATED"); },
};
export function shortlistLabel(value: string | null | undefined, missing = wf('noMetric')): string {
  return value == null || value === '' ? missing : labels[value] ?? wf('unknownStatus');
}
const readinessReasons: Record<string, string> = {
  get READY() { return wf("readinessREADY"); },
  get MANUAL_CONTACT() { return wf("readinessMANUAL_CONTACT"); },
  get UNAVAILABLE() { return wf("readinessUNAVAILABLE"); },
  get ALREADY_CONTACTED() { return wf("readinessALREADY_CONTACTED"); },
};
export const readinessReason = (status: string) => readinessReasons[status] ?? wf('unknownContact');
export const outreachLabel = (status: string) => status === 'ALREADY_EXISTS' ? wf('existingContact') : shortlistLabel(status);
