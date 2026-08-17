import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "bottest.ai | Automated QA for your Chatbot",
    short_name: "bottest.ai",
    description: "Peace of mind in your AI Chatbot with no-code automation, at 1/10th the cost.",
    start_url: "/",
    display: "standalone",
    background_color: "#FDFCFA",
    theme_color: "#D6E6F7",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
