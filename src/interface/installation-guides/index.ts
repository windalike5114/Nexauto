export type InstallationGuide = {
  number: string;
  vehicleExamples: string;
  armType: string;
  videoUrl: string;
  image?: string;
  armImage?: string;
};

export { readRefinedInstallationGuide, guideNumberFromTopic, guideNumberFromHash } from './client';
export { installationVideoSource, type InstallationVideoSource } from './video';

export const installationGuides: InstallationGuide[] = [
  {
    "number": "01",
    image: "/installation-guides/adapter-01.png",
    armImage: "/installation-guides/arm-01.png",
    "vehicleExamples": "Selected European vehicles including Volvo S40, Mondeo, Peugeot 308/508, Land Rover Evoque",
    "armType": "19 mm Push Button",
    "videoUrl": "https://youtu.be/MSiyjX_7uFw"
  },
  {
    "number": "02",
    image: "/installation-guides/adapter-02.png",
    armImage: "/installation-guides/arm-02.png",
    "vehicleExamples": "Selected Chinese, Japanese and Korean vehicles with common U hook arms",
    "armType": "U-Hook",
    "videoUrl": "https://youtu.be/XAseEfOveoc"
  },
  {
    "number": "03",
    image: "/installation-guides/adapter-03.png",
    armImage: "/installation-guides/arm-03.png",
    "vehicleExamples": "Selected Focus, Skoda, Golf, Touran, Touareg, Benz E-class, Cayenne applications",
    "armType": "Side Pin 5 x 22 mm",
    "videoUrl": "https://youtu.be/5Nsca7MFKeE"
  },
  {
    "number": "04",
    image: "/installation-guides/adapter-04.png",
    armImage: "/installation-guides/arm-04.png",
    "vehicleExamples": "Selected Audi A4, Audi A5, Audi Q3, Audi Q5 and Volkswagen applications",
    "armType": "16 mm Slim Push Button",
    "videoUrl": "https://youtu.be/iNAQs10VQjc"
  },
  {
    "number": "05",
    image: "/installation-guides/adapter-05.png",
    armImage: "/installation-guides/arm-05.png",
    "vehicleExamples": "Selected BMW 5 Series, 6 Series, M5 and M6 applications",
    "armType": "Top Lock",
    "videoUrl": "https://youtu.be/T2tWhobFFdw"
  },
  {
    "number": "06",
    image: "/installation-guides/adapter-06.png",
    armImage: "/installation-guides/arm-06.png",
    "vehicleExamples": "Selected Audi A6, RS6, S5, S6 and Seat Altea applications",
    "armType": "Claw Arm",
    "videoUrl": "https://youtu.be/8ZBjcipm474"
  },
  {
    "number": "07",
    image: "/installation-guides/adapter-07.png",
    armImage: "/installation-guides/arm-07.png",
    "vehicleExamples": "Selected Peugeot 307, Renault Koleos, Volvo and new BMW applications",
    "armType": "Pinch Tab",
    "videoUrl": "https://youtu.be/F-HF4EVV2CE"
  },
  {
    "number": "08",
    image: "/installation-guides/adapter-08.png",
    armImage: "/installation-guides/arm-08.png",
    "vehicleExamples": "Selected BMW 5 Series, BMW GT and BMW 7 Series applications",
    "armType": "Side Pin 5 x 17 mm",
    "videoUrl": "https://youtu.be/osrg0hBWLaA"
  },
  {
    "number": "09",
    image: "/installation-guides/adapter-09.png",
    armImage: "/installation-guides/arm-09.png",
    "vehicleExamples": "Selected Audi A4/A6/A8, Aston Martin Rapide, Benz C-class and CLK-class applications",
    "armType": "Pin Lock",
    "videoUrl": "https://youtu.be/p_xHnEMuZyA"
  },
  {
    "number": "10",
    image: "/installation-guides/adapter-10.png",
    armImage: "/installation-guides/arm-10.png",
    "vehicleExamples": "Selected Renault, BMW Mini, Citroen, Dacia, Fiat, Sandero and Peugeot Traveller applications",
    "armType": "Bayonet",
    "videoUrl": "https://youtu.be/hMYarBdCesU"
  },
  {
    "number": "11",
    image: "/installation-guides/adapter-11.png",
    armImage: "/installation-guides/arm-11.png",
    "vehicleExamples": "Selected newer Mercedes-Benz applications",
    "armType": "Mercedes-Benz Style Arm",
    "videoUrl": "https://youtu.be/aVLp8MuaP08"
  },
  {
    "number": "12",
    image: "/installation-guides/adapter-12.png",
    armImage: "/installation-guides/arm-12.png",
    "vehicleExamples": "Selected Toyota, Mazda, Lexus, Land Rover, Subaru, Jaguar and BMW X3/X4 applications",
    "armType": "15 mm Push Button",
    "videoUrl": "https://youtu.be/e6LhtUXTWQw"
  },
  {
    "number": "13",
    image: "/installation-guides/adapter-13.png",
    armImage: "/installation-guides/arm-13.png",
    "vehicleExamples": "Selected Holden Colorado, Trailblazer and Ford Ecosport applications",
    "armType": "Ecosport Style Arm",
    "videoUrl": "https://youtu.be/aA447VO0eE4"
  },
  {
    "number": "14",
    image: "/installation-guides/adapter-14.png",
    armImage: "/installation-guides/arm-14.png",
    "vehicleExamples": "Selected MG ZS and Roewe RX3 applications",
    "armType": "MG ZS Style Arm",
    "videoUrl": "https://youtu.be/4nnAcByQyH4"
  },
  {
    "number": "15",
    image: "/installation-guides/adapter-15.png",
    armImage: "/installation-guides/arm-15.png",
    "vehicleExamples": "Selected BMW Mini, BMW X2, Renault Kadjar and Renault Captur applications",
    "armType": "Mini Style Arm",
    "videoUrl": "https://youtu.be/c-karvrhxLg"
  },
  {
    "number": "16",
    image: "/installation-guides/adapter-16.png",
    armImage: "/installation-guides/arm-16.png",
    "vehicleExamples": "Selected BMW 1/2 Series, newer Mercedes-Benz C-class and newer Audi A3 applications",
    "armType": "9 / 7.3 mm Arm",
    "videoUrl": "https://youtu.be/0Ci-_ikuENg"
  },
  {
    "number": "17",
    image: "/installation-guides/adapter-17.png",
    armImage: "/installation-guides/arm-17.png",
    "vehicleExamples": "Compare the supplied adapter and wiper arm; width alone does not confirm vehicle compatibility.",
    "armType": "16 mm Push Button (Style 2)",
    "videoUrl": "https://youtu.be/QyPmK6F5OVg"
  },
  {
    "number": "18",
    image: "/installation-guides/adapter-18.png",
    armImage: "/installation-guides/arm-18.png",
    "vehicleExamples": "Compare the supplied adapter and wiper arm; width alone does not confirm vehicle compatibility.",
    "armType": "19 mm Push Button (Style 2)",
    "videoUrl": "https://youtu.be/2s7r8tH3AHU"
  }
];
