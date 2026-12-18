export type AttributeValue = string | number | boolean;
export type AttributeRecord = {
    [x: string]: string | number | boolean;
};
export type CartProductReference = {
    productId?: string | undefined;
    variantId?: string | undefined;
    sku?: string | undefined;
    category?: string | undefined;
};
export type CartVehicleContext = {
    applicationId?: string | undefined;
    applicationKind?: "legacy" | "canonical" | undefined;
    make?: string | undefined;
    model?: string | undefined;
    year?: number | undefined;
    series?: string | undefined;
    body?: string | undefined;
    label?: string | undefined;
};
export type SelectedFitment = {
    driverLengthIn?: number | undefined;
    passengerLengthIn?: number | undefined;
    rearLengthIn?: number | null | undefined;
    connectorCode?: string | undefined;
};
export type CartPromotionInput = {
    couponCode?: string | undefined;
    welcomeRewardRequested?: boolean | undefined;
};
export type CartItem = {
    product: {
        productId?: string | undefined;
        variantId?: string | undefined;
        sku?: string | undefined;
        category?: string | undefined;
    };
    quantity: number;
    attributes: Record<string, string | number | boolean>;
    vehicle?: {
        applicationId?: string | undefined;
        applicationKind?: "legacy" | "canonical" | undefined;
        make?: string | undefined;
        model?: string | undefined;
        year?: number | undefined;
        series?: string | undefined;
        body?: string | undefined;
        label?: string | undefined;
    } | undefined;
    selectedFitment?: {
        driverLengthIn?: number | undefined;
        passengerLengthIn?: number | undefined;
        rearLengthIn?: number | null | undefined;
        connectorCode?: string | undefined;
    } | undefined;
};
export type Cart = {
    items: {
        product: {
            productId?: string | undefined;
            variantId?: string | undefined;
            sku?: string | undefined;
            category?: string | undefined;
        };
        quantity: number;
        attributes: Record<string, string | number | boolean>;
        vehicle?: {
            applicationId?: string | undefined;
            applicationKind?: "legacy" | "canonical" | undefined;
            make?: string | undefined;
            model?: string | undefined;
            year?: number | undefined;
            series?: string | undefined;
            body?: string | undefined;
            label?: string | undefined;
        } | undefined;
        selectedFitment?: {
            driverLengthIn?: number | undefined;
            passengerLengthIn?: number | undefined;
            rearLengthIn?: number | null | undefined;
            connectorCode?: string | undefined;
        } | undefined;
    }[];
    promotion?: {
        couponCode?: string | undefined;
        welcomeRewardRequested?: boolean | undefined;
    } | undefined;
};
