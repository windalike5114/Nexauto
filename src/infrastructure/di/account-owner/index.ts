import {createSessionClient as createClient} from '@/src/infrastructure/di/session-server';
import {makeAccountOwner} from '../../../application/account';
import {makeAccountOwnerRepository,makeAccountProfileRepository} from '../../account';
import {serviceDatabase} from '../database';

const profiles=makeAccountProfileRepository(serviceDatabase);
export const readAccountOwner=makeAccountOwner(makeAccountOwnerRepository(createClient,profiles.upsert));
