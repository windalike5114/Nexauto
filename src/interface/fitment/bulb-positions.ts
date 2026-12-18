const positionLabels: Record<string, string> = {
  headlight_low: 'Low beam', headlight_high: 'High beam', fog_front: 'Front fog light', fog_rear: 'Rear fog light',
  indicator_front: 'Front indicator', indicator_rear: 'Rear indicator', indicator_side: 'Side indicator',
  brake: 'Brake light', tail: 'Tail light', reverse: 'Reversing light', number_plate: 'Number plate light',
  interior: 'Interior light', daytime_running: 'Daytime running light', parking: 'Parking light',
};

export function bulbFitmentPositionLabels(positions: string[] = []) {
  return [...new Set(positions.flatMap(position => {
    const label = Object.hasOwn(positionLabels, position) ? positionLabels[position] : undefined;
    return label ? [label] : [];
  }))];
}
