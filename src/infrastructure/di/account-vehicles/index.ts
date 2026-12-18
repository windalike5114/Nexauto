import {makeAccountVehicleRepository} from '../../account';
import {serviceDatabase} from '../database';
import {makeAccountVehicleHandlers} from '../../../interface/account';
import {readAccountOwner} from '../account-owner';
const handlers=makeAccountVehicleHandlers({owner:readAccountOwner,repository:makeAccountVehicleRepository(serviceDatabase)});
export const accountVehiclePOST=handlers.POST,accountVehiclePATCH=handlers.PATCH,accountVehicleDELETE=handlers.DELETE;
