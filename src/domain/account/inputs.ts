export type CustomerAddressInput = {label:string;recipientName:string;company:string|null;phone:string|null;line1:string;line2:string|null;suburb:string|null;city:string;region:string|null;postcode:string;country:'NZ';isDefaultShipping:boolean};
export type CustomerAddressPatch = Partial<CustomerAddressInput>;
export type CustomerVehicleInput = {applicationId:string;applicationKind:'legacy'|'canonical';year:number;label:string|null;source:string;isDefault:boolean};
export type CustomerVehiclePatch = {label:string|null};
export type AddressImportCommand = {addresses:CustomerAddressInput[];invalid:number};
