import type {OrderEmailDelivery} from '@/lib/domain/email';
import {confirmationEmailInput,newOrderAlertInput,orderConfirmationMessage,newOrderAlertMessage} from '../../../interface/email';
import {sendEmail} from '../mail';
import {emailPresentation} from '../mail-config';
export const orderEmailDelivery:OrderEmailDelivery={
  async confirmation(order,eventId){await sendEmail(orderConfirmationMessage(confirmationEmailInput(order,eventId,new Date()),emailPresentation()));},
  async alert(order,eventId){await sendEmail(newOrderAlertMessage(newOrderAlertInput(order,eventId,new Date()),emailPresentation()));},
};
