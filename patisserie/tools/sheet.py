import sys
from PIL import Image
f=sys.argv[2:];W=Image.new('RGB',(1960,552*((len(f)+1)//2)))
for i,n in enumerate(f): W.paste(Image.open(f'shots/play-{n}.png').convert('RGB').resize((980,552)),((i%2)*980,(i//2)*552))
W.save(f'shots/{sys.argv[1]}.png')
