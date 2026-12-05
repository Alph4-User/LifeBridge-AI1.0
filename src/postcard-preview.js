const params=new URLSearchParams(location.search)
export const demo=params.has('postcardDemo') || document.documentElement.hasAttribute('data-postcard-demo')
