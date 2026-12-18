import 'server-only';
import {makeWiperRearSelection} from '../../../application/wiper-purchase';
import {fitmentRepository} from '../fitment';
import {wiperReader} from '../storefront-read';

export const readWiperRearSelection=makeWiperRearSelection({fitments:fitmentRepository,wipers:wiperReader});
