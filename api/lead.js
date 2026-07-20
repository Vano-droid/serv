// Vercel Serverless Function — /api/lead
// Принимает данные формы с сайта, создаёт Контакт и Лид в Bitrix24.
// Ключ вебхука хранится ТОЛЬКО в переменной окружения на Vercel,
// в браузер не попадает никогда.

export default async function handler(req, res) {
  // Укажите здесь ТОЧНЫЙ домен вашего сайта на Битриксе (без слэша на конце).
  // Это единственный домен, которому разрешено дёргать эту функцию.
  const ALLOWED_ORIGIN = "https://leadgeneration-elephant.bitrix24site.ru";

  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Preflight-запрос браузера
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  const { name, phone, business, website } = req.body || {};

  // Honeypot: скрытое поле "website" видят только боты (заполняют его).
  // Людям оно не видно и не заполняется. Отвечаем "успех", чтобы бот не понял, что его отсеяли.
  if (website) {
    return res.status(200).json({ success: true });
  }

  if (!name || !phone) {
    return res.status(400).json({ success: false, message: "Заполните имя и телефон" });
  }

  const cleanPhone = String(phone).replace(/[^\d+]/g, "");
  if (cleanPhone.length < 10) {
    return res.status(400).json({ success: false, message: "Некорректный номер телефона" });
  }

  const BITRIX_WEBHOOK = process.env.BITRIX_WEBHOOK;
//   const BITRIX_WEBHOOK = process.env.BITRIX_WEBHOOK_LEAD;
  if (!BITRIX_WEBHOOK) {
    console.error("BITRIX_WEBHOOK не задан в переменных окружения Vercel");
    return res.status(500).json({ success: false, message: "Ошибка конфигурации сервера" });
  }

  try {
    // 1. Создаём контакт
    const contactRes = await fetch(BITRIX_WEBHOOK + "crm.contact.add.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          NAME: name,
          PHONE: [{ VALUE: cleanPhone, VALUE_TYPE: "WORK" }],
          COMMENTS: business ? "Сфера бизнеса: " + business : ""
        }
      })
    });
    const contactData = await contactRes.json();

    if (contactData.error) {
      throw new Error(contactData.error_description || contactData.error);
    }

    const contactId = contactData.result;

    // 2. Создаём лид, привязанный к контакту
    // const leadRes = await fetch(BITRIX_WEBHOOK_LEAD + "crm.lead.add.json", {
    //   method: "POST",
    //   headers: { "Content-Type": "application/json" },
    //   body: JSON.stringify({
    //     fields: {
    //       TITLE: name+business,
    //       NAME: name,
    //       PHONE: [{ VALUE: cleanPhone, VALUE_TYPE: "WORK" }],
    //       COMMENTS: business ? "Сфера бизнеса: " + business : "",
    //       CONTACT_ID: contactId,
    //       SOURCE_ID: "WEB"
    //     }
    //   })
    // });
    //const leadData = await leadRes.json();

    // if (leadData.error) {
    //   throw new Error(leadData.error_description || leadData.error);
    // }

    return res.status(200).json({ success: true });

  } catch (err) {
    console.error("Bitrix24 error:", err.message);
    return res.status(500).json({ success: false, message: "Ошибка при отправке в CRM" });
  }
}
