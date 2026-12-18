import {makeAdminWrite} from '../../../application/admin-write';
import {makeAdminWriteRepository} from '../../admin-write';
import {parseAdminWrite} from '../../../interface/admin-write';
import type {AdminWriteCommand} from '../../../domain/admin-write';
import {resultValue} from '../../../interface/result';
import {checkAdminAccess} from '../admin-access';
import {serviceDatabase} from '../database';
import {writeSystemAuditEvent} from '../audit';
import {invalidateStorefrontHighlights} from '../storefront-highlights';
const write=makeAdminWrite({authorize:checkAdminAccess,repository:makeAdminWriteRepository(serviceDatabase),
  audit:{write:writeSystemAuditEvent},catalogue:{invalidate:invalidateStorefrontHighlights}});
export async function writeAdminForm(kind:AdminWriteCommand['kind'],form:FormData){return resultValue(await write(parseAdminWrite(kind,form)));}
