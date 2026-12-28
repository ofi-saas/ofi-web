const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCOPES = 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/spreadsheets';

let tokenClient: any;
let accessToken: string | null = null;

// ... (initGoogleIdentity and requestGmailAccess remain the same)
export function initGoogleIdentity() {
  if (typeof window === 'undefined' || !(window as any).google) return;
  
  tokenClient = (window as any).google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: (tokenResponse: any) => {
      if (tokenResponse.error !== undefined) {
        throw (tokenResponse);
      }
      accessToken = tokenResponse.access_token;
    },
  });
}

export function requestGoogleAccess(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (accessToken) {
      resolve(accessToken);
      return;
    }
    
    if (!tokenClient) {
      initGoogleIdentity();
    }
    
    if (!tokenClient) {
      reject(new Error("Google Identity Services script not loaded yet."));
      return;
    }

    tokenClient.callback = (tokenResponse: any) => {
      if (tokenResponse.error !== undefined) {
        reject(tokenResponse);
      }
      accessToken = tokenResponse.access_token;
      resolve(tokenResponse.access_token);
    };

    tokenClient.requestAccessToken({prompt: 'consent'});
  });
}

export async function sendEmail(token: string, to: string, subject: string, body: string) {
  const emailLines = [
    `To: ${to}`,
    'Content-Type: text/html; charset=utf-8',
    'MIME-Version: 1.0',
    `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    '',
    (body || '').replace(/\n/g, '<br>')
  ];
  
  const email = emailLines.join('\r\n');
  const base64EncodedEmail = btoa(unescape(encodeURIComponent(email))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ raw: base64EncodedEmail })
  });

  if (!response.ok) {
    throw new Error('Error al enviar el correo');
  }
  return await response.json();
}

export async function fetchLatestEmails(token: string, count = 5): Promise<string> {
  // 1. Fetch message IDs
  const listResponse = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${count}&q=-in:chats`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  
  if (!listResponse.ok) {
    throw new Error("Error fetching emails list");
  }
  
  const listData = await listResponse.json();
  const messages = listData.messages || [];
  
  if (messages.length === 0) {
    return "No se encontraron correos recientes.";
  }

  // 2. Fetch details for each message
  let emailsSummary = "Últimos correos recibidos:\n\n";
  
  for (const msg of messages) {
    const detailResponse = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    
    if (detailResponse.ok) {
      const detail = await detailResponse.json();
      const headers = detail.payload.headers;
      const subject = headers.find((h: any) => h.name === 'Subject')?.value || 'Sin Asunto';
      const from = headers.find((h: any) => h.name === 'From')?.value || 'Desconocido';
      const date = headers.find((h: any) => h.name === 'Date')?.value || '';
      
      emailsSummary += `De: ${from}\nFecha: ${date}\nAsunto: ${subject}\nResumen: ${detail.snippet}\n---\n`;
    }
  }

  return emailsSummary;
}
