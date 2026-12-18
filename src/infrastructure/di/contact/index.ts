import {makeSubmitContact} from '../../../application/contact';
import {makeContactHandler} from '../../../interface/contact';
import {makeContactRepository} from '../../contact';
import {serviceDatabase} from '../database';
import {readStoredVehicleContext} from '../vehicle-selection';
import {contactEmailMessages} from '../../../interface/email';
import {sendEmail} from '../mail';
import {emailPresentation} from '../mail-config';
import type {ContactEnquiry} from '../../../domain/contact';
async function sendContactEmails(input:ContactEnquiry){
  for(const message of contactEmailMessages(input,emailPresentation(),new Date()))await sendEmail(message);
}
const attempts=new Map<string,{count:number;resetAt:number}>();
function rateLimited(key:string){
  const now=Date.now();
  for(const [id,attempt] of attempts)if(attempt.resetAt<now)attempts.delete(id);
  const current=attempts.get(key)??{count:0,resetAt:now+600000};
  current.count++;attempts.set(key,current);return current.count>5;
}
export const contactPOST=makeContactHandler({rateLimited,
  submit:makeSubmitContact(makeContactRepository(serviceDatabase,sendContactEmails),readStoredVehicleContext)});
