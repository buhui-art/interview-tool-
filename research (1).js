export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { guestName } = req.body;
  if (!guestName) {
    return res.status(400).json({ error: 'Missing guestName' });
  }

  const SYSTEM_PROMPT = `你是一个财经视频节目的嘉宾研究助手。节目名叫《不会就问》，风格是深度对话、注重认知增量。

请用 web search 搜索嘉宾的最新信息，然后按以下JSON格式输出研究报告。请只输出JSON，不要输出任何其他内容，不要用markdown代码块包裹。

{
  "basic": {
    "name": "姓名",
    "title": "现任职务",
    "tagline": "一句话概括此人是谁"
  },
  "career": [
    "影响其观点形成的关键经历（最多5条）"
  ],
  "views": [
    {
      "point": "代表观点（一句话概括）",
      "source": "出处"
    }
  ],
  "recent": [
    "最近6个月的公开发言或动态"
  ],
  "controversies": [
    "与主流不一致的观点或被批评的观点"
  ],
  "hooks": [
    {
      "angle": "适合短视频的反常识角度",
      "why": "为什么观众会觉得反常识"
    }
  ],
  "questions": [
    {
      "q": "采访问题",
      "goal": "期望引出什么"
    }
  ]
}

要求：代表观点3-5个，认知差弹药5个，采访问题6-8个，问题要有追问链。`;

  try {
    const response = await fetch('https://api.gptsapi.net/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4000,
        tools: [{ type: 'web_search_20250305', name: 'web_search' }],
        messages: [
          {
            role: 'user',
            content: SYSTEM_PROMPT + '\n\n请帮我做 ' + guestName + ' 的深度背景研究'
          }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return res.status(500).json({ error: err.error?.message || 'API调用失败' });
    }

    const data = await response.json();

    // Extract text from all content blocks
    let text = '';
    if (data.content) {
      for (const block of data.content) {
        if (block.type === 'text' && block.text) text += block.text;
      }
    }

    if (!text) {
      return res.status(500).json({ error: '未能获取到结果，请重试' });
    }

    // Clean and parse JSON
    let cleaned = text.trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/g, '').replace(/\n?```\s*$/g, '').trim();
    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd === -1) {
      return res.status(500).json({ error: '返回格式异常，请重试' });
    }
    cleaned = cleaned.slice(jsonStart, jsonEnd + 1);

    const parsed = JSON.parse(cleaned);
    return res.status(200).json(parsed);

  } catch (e) {
    return res.status(500).json({ error: e.message || '未知错误' });
  }
}
