import {makeWiperFitmentQueries} from '../../../interface/wiper-fitment';
import {vehicleRepository} from '../vehicle';
import {fitmentRepository} from '../fitment';
import {makeWiperProductMatches} from '../../../application/wiper-fitment';
import {wiperReader} from '../storefront-read';
export const readWiperProductMatches=makeWiperProductMatches(wiperReader);
export const {listWiperFitmentMakes,listWiperFitmentModels,listWiperFitmentYears,listWiperFitmentVariants,findWiperLengthFitments}=
  makeWiperFitmentQueries({vehicles:vehicleRepository,wipers:fitmentRepository});
