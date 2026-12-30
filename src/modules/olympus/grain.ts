import type { GL } from "@/lib/gl";
import { compiled, makeTexture, Warm } from "@/lib/scene";
import { SKY_VERT } from "@/modules/sky/shaders";
import { GRAIN_FRAG } from "./shaders";

const SIZE = 1024;

/** The texture of the marble: drawn once, shared by all the stones. */
export const stoneGrain = (gl: GL) =>
  new Warm(function* () {
    const { program } = yield* compiled(gl, { program: [SKY_VERT, GRAIN_FRAG] });
    const tex = makeTexture(gl, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, [SIZE, SIZE], gl.LINEAR)!;
    const fbo = gl.createFramebuffer();
    const vao = gl.createVertexArray();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, SIZE, SIZE);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(program.id);
    gl.uniform2f(program.u.uRes, SIZE, SIZE);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program.id);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return tex;
  });
export type StoneGrain = ReturnType<typeof stoneGrain>;
