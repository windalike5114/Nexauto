import {writeSystemAuditEvent} from '../audit';
import {makeAccountAddressRepository} from '../../account';
import {serviceDatabase} from '../database';
import {makeAddressHandlers} from '../../../interface/addresses';
import {readAccountOwner} from '../account-owner';
const handlers=makeAddressHandlers({owner:readAccountOwner,repository:makeAccountAddressRepository(serviceDatabase,{write:writeSystemAuditEvent})});
export const addressGET=handlers.GET,addressPOST=handlers.POST,addressPATCH=handlers.PATCH,addressDELETE=handlers.DELETE,addressDEFAULT=handlers.DEFAULT,addressIMPORT=handlers.IMPORT;
