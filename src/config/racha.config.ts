// src/config/racha.config.ts
import { FUT7PRO_OFFICIAL_SUPPORT_EMAIL, FUT7PRO_OFFICIAL_WHATSAPP_URL } from "./fut7pro-contact";

export const rachaConfig = {
  nome: "Fut7Pro",
  slug: "fut7pro",
  logo: "/images/logos/logo_fut7pro.png", // caminho correto com underline
  cores: {
    primária: "#FFCC00",
    secundária: "#1A1A1A",
  },
  frases: {
    principal:
      "Fut7Pro, plataforma para organizar racha de Futebol 7, com sorteio inteligente de times e rankings automáticos.",
    slogan: "Fut7Pro – O jogo começa aqui.",
  },
  urls: {
    site: "https://www.fut7pro.com.br",
    api: "https://api.fut7pro.com.br",
    suporte: FUT7PRO_OFFICIAL_SUPPORT_EMAIL,
    whatsapp: FUT7PRO_OFFICIAL_WHATSAPP_URL,
  },
  seo: {
    title: "Fut7Pro - Sistema para Racha, Fut7 e Futebol Amador",
    description:
      "Fut7Pro é o primeiro sistema do mundo focado 100% no Futebol 7 entre amigos. Gerencie seu racha, estatísticas, partidas e muito mais.",
    keywords: "fut7pro, racha, futebol 7, sistema, estatísticas, partidas, futebol amador",
  },
  storage: {
    configKey: "fut7pro-config",
  },
};
