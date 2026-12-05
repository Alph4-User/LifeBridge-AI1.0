# API
GET /api/health returns mode.
POST /api/compare accepts paths (id,salary,rent,other,deductions,travel,rate,minutes) and weight (0–100). Monthly local currency; rate RMB per local unit; daily roundtrip minutes; 22 workdays.
POST /api/evidence accepts raw search JSON; output items with title,text,url,source,editTime.
Live API endpoint/auth/params/limits must be verified before enabling. No external transmission of personal profile by default.