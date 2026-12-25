#!/bin/bash
set -eu
ffmpeg -loglevel error -f lavfi -i 'color=c=0x201748:s=960x540:d=24:r=15' -vf "
drawbox=x=600:y=40:w=295:h=450:color=white:t=fill,
drawbox=x=625:y=85:w=147:h=21:color=0x202436:t=fill,
drawbox=x=625:y=130:w=230:h=8:color=0xd8d8ea:t=fill,
drawbox=x=625:y=195:w=244:h=46:color=0x75778a:t=2:enable='gte(t,7)',
drawbox=x=625:y=287:w=244:h=46:color=0x75778a:t=2:enable='gte(t,7)',
drawbox=x=625:y=378:w=244:h=47:color=0x6140ed:t=fill:enable='gte(t,14)',
drawtext=text='NEXTGEN  /  DESIGN STUDIO':fontsize=18:fontcolor=0xffc525:x=55:y=75,
drawtext=text='Wireframing':fontsize=52:fontcolor=white:x=55:y=143,
drawtext=text='Start with a frame and page title.':fontsize=26:fontcolor=white:x=55:y=255:enable='lt(t,7)',
drawtext=text='Add two labelled inputs.':fontsize=26:fontcolor=white:x=55:y=255:enable='between(t,7,14)',
drawtext=text='Email':fontsize=17:fontcolor=black:x=625:y=167:enable='gte(t,7)',
drawtext=text='Password':fontsize=17:fontcolor=black:x=625:y=259:enable='gte(t,7)',
drawtext=text='Sign in':fontsize=18:fontcolor=white:x=715:y=390:enable='gte(t,14)',
drawtext=text='Make one action stand out.':fontsize=26:fontcolor=white:x=55:y=255:enable='gte(t,14)',
drawtext=text='Now try it in Figma.':fontsize=24:fontcolor=0xffc525:x=55:y=310:enable='gte(t,19)'
" -codec:v libx264 -pix_fmt yuv420p -movflags faststart -y public/wireframe.mp4
